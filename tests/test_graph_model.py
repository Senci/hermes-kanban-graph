"""Backend model tests on a throwaway kanban DB. Stdlib only:
python3 -m unittest discover -s tests -v"""

from __future__ import annotations

import importlib.util
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent


def _load(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


gm = _load("kg_graph_model", ROOT / "dashboard" / "graph_model.py")

SCHEMA = """
create table tasks (id text primary key, title text, body text, assignee text, status text,
  priority int, created_at int, started_at int, completed_at int, result text,
  model_override text, current_run_id int, last_heartbeat_at int);
create table task_links (parent_id text, child_id text);
create table task_events (id integer primary key, task_id text, run_id int, kind text, created_at int);
create table task_runs (id integer primary key, task_id text, profile text, status text, outcome text,
  started_at int, ended_at int, last_heartbeat_at int, error text, summary text);
"""

# a -> b -> c, a -> c (implied), d alone; c is done, e archived
TASKS = [("a", "todo"), ("b", "running"), ("c", "done"), ("d", "blocked"), ("e", "archived")]
LINKS = [("a", "b"), ("b", "c"), ("a", "c"), ("c", "e")]


def make_board(tmp: Path, slug: str = "demo"):
    db = tmp / slug / "kanban.db"
    db.parent.mkdir(parents=True)
    con = sqlite3.connect(db)
    con.executescript(SCHEMA)
    for i, (tid, status) in enumerate(TASKS):
        con.execute("insert into tasks (id, title, status, created_at, current_run_id) values (?,?,?,?,?)",
                    (tid, f"Task {tid}", status, 1000 + i, 1 if tid == "b" else None))
    con.executemany("insert into task_links values (?,?)", LINKS)
    con.execute("insert into task_runs (id, task_id, profile, status, started_at) values (1,'b','default','running',1500)")
    con.execute("insert into task_events (task_id, kind, created_at) values ('b','claimed',1500)")
    con.commit()
    con.close()
    return gm.Board(slug=slug, name="Demo", db=db)


class GraphModelTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.board = make_board(self.tmp)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def build(self, **kw):
        return gm.build([self.board], root=self.tmp, **kw)

    def test_archived_hidden_by_default(self) -> None:
        g = self.build()
        self.assertEqual({t["id"] for t in g["tasks"]}, {"a", "b", "c", "d"})
        self.assertEqual(g["hidden"], ["archived"])
        self.assertNotIn(["demo/c", "demo/e"], g["links"])

    def test_hide_counts_links_to_hidden_tasks(self) -> None:
        g = self.build(hide={"done"})
        ids = {t["id"]: t for t in g["tasks"]}
        self.assertNotIn("c", ids)
        self.assertEqual(ids["a"]["hx"], {"p": 0, "c": 1})
        self.assertEqual(g["links"], [["demo/a", "demo/b"]])

    def test_focus_keeps_lineage(self) -> None:
        g = self.build(focus={"running"})
        self.assertEqual({t["id"] for t in g["tasks"]}, {"a", "b", "c"})
        self.assertEqual(g["focus"], ["running"])

    def test_node_keys_and_runs(self) -> None:
        b = next(t for t in self.build()["tasks"] if t["id"] == "b")
        self.assertEqual(b["k"], "demo/b")
        self.assertEqual([r["id"] for r in b["runs"]], [1])
        self.assertIsNone(b["live"])  # no state.db under the temp root

    def test_running_task_and_run_carry_their_heartbeat(self) -> None:
        con = sqlite3.connect(self.board.db)
        con.execute("update tasks set last_heartbeat_at = 1700 where id = 'b'")
        con.execute("update task_runs set last_heartbeat_at = 1710 where id = 1")
        con.commit()
        con.close()
        b = next(t for t in self.build()["tasks"] if t["id"] == "b")
        self.assertEqual((b["hb"], b["runs"][0]["hb"]), (1700, 1710))

    def test_db_opened_read_only(self) -> None:
        con = gm.ro_connect(self.board.db)
        try:
            with self.assertRaises(sqlite3.OperationalError):
                con.execute("insert into task_links values ('x','y')")
        finally:
            con.close()

    def test_latest_event_id(self) -> None:
        self.assertEqual(gm.latest_event_id(self.board.db), 1)

    def test_build_retries_unreadable_board_once_and_recovers(self) -> None:
        read_board = gm.read_board

        def retry(*args):
            if read.call_count == 1:
                raise sqlite3.DatabaseError("transient read failure")
            return read_board(*args)

        with patch.object(gm, "read_board", side_effect=retry) as read, patch.object(gm.time, "sleep") as sleep:
            self.assertEqual([b["slug"] for b in self.build()["boards"]], ["demo"])
        self.assertEqual(read.call_count, 2)
        sleep.assert_called_once_with(0.2)

    def test_lineage(self) -> None:
        self.assertEqual(gm.lineage({"b"}, LINKS), {"a", "b", "c", "e"})

    def _state_db(self, sessions, messages=()) -> None:
        con = sqlite3.connect(self.tmp / "state.db")
        con.executescript("create table sessions (id text primary key, source text, title text, started_at real);"
                          "create table messages (id integer primary key, session_id text, role text,"
                          " content text, tool_calls text, timestamp real);")
        con.executemany("insert into sessions values (?,?,?,?)", sessions)
        con.executemany("insert into messages (session_id, role, content, tool_calls, timestamp)"
                        " values (?,?,?,?,?)", messages)
        con.commit()
        con.close()

    def test_live_worker_returns_own_titled_session(self) -> None:
        self._state_db([("session-a", "kanban", "Task A", 1003)],
                       [("session-a", "assistant", "working", "[]", 1004)])
        got = gm.live_worker(self.tmp, "default", "Task A", 1000)
        self.assertEqual((got["sid"], got["say"]), ("session-a", "working"))

    def test_live_worker_never_borrows_another_task_session(self) -> None:
        self._state_db([("session-b", "kanban", "Task B", 1002), ("session-u", "kanban", None, 1005)])
        self.assertIsNone(gm.live_worker(self.tmp, "default", "Task A", 1000))


class GraphRoutesTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.board = make_board(self.tmp)
        # Only stub hosting/import seams so the CI suite stays stdlib-only.
        fastapi = ModuleType("fastapi")
        fastapi.APIRouter = lambda: SimpleNamespace(get=lambda path: lambda fn: fn)
        fastapi.HTTPException = RuntimeError
        fastapi.Query = lambda default=None, **kw: default
        cli = ModuleType("hermes_cli")
        cli.kanban_db = None
        constants = ModuleType("hermes_constants")
        constants.get_default_hermes_root = lambda: self.tmp
        with patch.dict(sys.modules, {m.__name__: m for m in (fastapi, cli, constants)}):
            self.api = _load("kg_plugin_api", ROOT / "dashboard" / "plugin_api.py")

    def graph(self, *boards):
        with patch.object(self.api, "_boards", return_value=list(boards)):
            return self.api.get_graph(board=[], focus=[], hide=[], include_archived=False,
                                      include_archived_boards=False)

    def test_graph_keeps_readable_board_when_another_board_is_unreadable(self) -> None:
        unreadable = self.tmp / "unreadable.db"
        unreadable.write_bytes(b"not a SQLite database")
        bad = gm.Board(slug="bad", name="Bad", db=unreadable)
        graph = self.graph(bad, self.board)
        self.assertEqual([b["slug"] for b in graph["boards"]], ["demo"])
        self.assertEqual({t["b"] for t in graph["tasks"]}, {"demo"})
        self.assertEqual(graph["links"], [["demo/a", "demo/b"], ["demo/b", "demo/c"], ["demo/a", "demo/c"]])
        self.assertEqual(graph["cursors"], {"bad": 0, "demo": 1})

    def test_graph_keeps_tasks_when_only_event_cursor_is_unavailable(self) -> None:
        with sqlite3.connect(self.board.db) as con:
            con.execute("drop table task_events")
        con.close()
        graph = self.graph(self.board)
        self.assertEqual([b["slug"] for b in graph["boards"]], ["demo"])
        self.assertEqual(graph["cursors"], {"demo": 0})


if __name__ == "__main__":
    unittest.main()
