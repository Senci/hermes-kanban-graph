"""Backend model tests on a throwaway kanban DB. Stdlib only:
python3 -m unittest discover -s tests -v"""

from __future__ import annotations

import importlib.util
import os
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


def make_board_db(db: Path, slug: str = "demo"):
    db.parent.mkdir(parents=True, exist_ok=True)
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


def make_empty_board_db(db: Path, slug: str = "empty"):
    db.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(db)
    con.executescript(SCHEMA)
    con.commit()
    con.close()
    return gm.Board(slug=slug, name="Empty", db=db)


def make_board(tmp: Path, slug: str = "demo"):
    return make_board_db(tmp / slug / "kanban.db", slug)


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


class BoardResolutionTest(unittest.TestCase):
    """Board resolution mirrors `hermes kanban`: kanban home, current file, HERMES_KANBAN_BOARD
    and HERMES_KANBAN_DB; two profiles see the same shared boards."""

    def setUp(self) -> None:
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.default_db = self.root / "kanban.db"
        self.demo_db = self.root / "kanban" / "boards" / "demo" / "kanban.db"
        make_board_db(self.default_db, "default")
        make_board_db(self.demo_db, "demo")
        self.entries = [
            {"slug": "default", "name": "Default", "db_path": str(self.default_db)},
            {"slug": "demo", "name": "Demo", "db_path": str(self.demo_db)},
            {"slug": "missing", "name": "Missing", "db_path": str(self.root / "kanban" / "boards" / "missing" / "kanban.db")},
        ]

    def resolve(self, env=None):
        return gm.resolve_boards(self.entries, root=self.root, env=env or {})

    def test_default_and_named_boards_resolved_missing_db_dropped(self) -> None:
        boards = self.resolve()
        self.assertEqual([b.slug for b in boards], ["default", "demo"])
        self.assertEqual([b.db for b in boards], [self.default_db, self.demo_db])

    def test_pin_overrides_active_default_board(self) -> None:
        pin = self.root / "pinned.db"
        make_board_db(pin, "default")
        boards = self.resolve({"HERMES_KANBAN_DB": str(pin)})
        by_slug = {b.slug: b for b in boards}
        self.assertEqual(by_slug["default"].db, pin)
        self.assertEqual(by_slug["demo"].db, self.demo_db)

    def test_pin_follows_hermes_kanban_board_env(self) -> None:
        pin = self.root / "pinned-demo.db"
        make_board_db(pin, "demo")
        boards = self.resolve({"HERMES_KANBAN_DB": str(pin), "HERMES_KANBAN_BOARD": "demo"})
        by_slug = {b.slug: b for b in boards}
        self.assertEqual(by_slug["demo"].db, pin)
        self.assertEqual(by_slug["default"].db, self.default_db)

    def test_pin_follows_current_file_when_board_env_unset(self) -> None:
        pin = self.root / "pinned-demo.db"
        make_board_db(pin, "demo")
        current = self.root / "kanban" / "current"
        current.parent.mkdir(parents=True, exist_ok=True)
        current.write_text("demo\n", encoding="utf-8-sig")
        boards = self.resolve({"HERMES_KANBAN_DB": str(pin)})
        by_slug = {b.slug: b for b in boards}
        self.assertEqual(by_slug["demo"].db, pin)
        self.assertEqual(by_slug["default"].db, self.default_db)

    def test_unknown_board_env_pin_is_not_silently_default(self) -> None:
        pin = self.root / "pinned-other.db"
        make_board_db(pin, "other")
        boards = self.resolve({"HERMES_KANBAN_DB": str(pin), "HERMES_KANBAN_BOARD": "other"})
        by_slug = {b.slug: b for b in boards}
        self.assertEqual(by_slug["default"].db, self.default_db)
        self.assertEqual(by_slug["other"].db, pin)

    def test_missing_boards_yield_empty_list_and_notice(self) -> None:
        self.default_db.unlink()
        self.demo_db.unlink()
        boards = self.resolve()
        self.assertEqual(boards, [])
        notice = gm.board_notice(self.root, boards, {})
        self.assertIsNotNone(notice)
        self.assertIn(str(self.root), notice)
        self.assertIn("No kanban boards", notice)

    def test_missing_pinned_db_is_dropped_and_noticed(self) -> None:
        pin = self.root / "nope.db"
        boards = self.resolve({"HERMES_KANBAN_DB": str(pin)})
        self.assertEqual([b.slug for b in boards], ["demo"])  # default pointed at the missing pin
        notice = gm.board_notice(self.root, boards, {"HERMES_KANBAN_DB": str(pin)})
        self.assertIn("HERMES_KANBAN_DB", notice)

    def test_two_profile_homes_resolve_the_same_boards(self) -> None:
        env_a = {"HERMES_HOME": str(self.root / "profiles" / "default")}
        env_b = {"HERMES_HOME": str(self.root / "profiles" / "marketing")}
        boards_a = gm.resolve_boards(self.entries, root=self.root, env=env_a)
        boards_b = gm.resolve_boards(self.entries, root=self.root, env=env_b)
        self.assertEqual([(b.slug, b.db) for b in boards_a], [(b.slug, b.db) for b in boards_b])

    def test_no_current_file_falls_back_to_default(self) -> None:
        self.assertFalse((self.root / "kanban" / "current").exists())
        self.assertEqual(gm.active_board_slug(self.root, {}), "default")

    def test_invalid_or_blank_configuration_ignored(self) -> None:
        for value in ("", "  ", "../evil", "Bad Slug!"):
            self.assertEqual(gm.normalize_board_slug(value), "")
        current = self.root / "kanban" / "current"
        current.parent.mkdir(parents=True, exist_ok=True)
        current.write_text("../evil\n", encoding="utf-8-sig")
        self.assertEqual(gm.active_board_slug(self.root, {}), "default")


class GraphRoutesTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.board = make_board(self.tmp)
        env = self.enterContext(patch.dict(os.environ, {"HERMES_KANBAN_DB": "", "HERMES_KANBAN_BOARD": "", "HERMES_KANBAN_HOME": ""}))
        self.env = env
        # Only stub hosting/import seams so the CI suite stays stdlib-only.
        class HTTPError(Exception):
            def __init__(self, status_code=500, detail=""):
                super().__init__(detail)
                self.status_code = status_code
                self.detail = detail

        fastapi = ModuleType("fastapi")
        fastapi.APIRouter = lambda: SimpleNamespace(get=lambda path: lambda fn: fn)
        fastapi.HTTPException = HTTPError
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

    def test_graph_without_boards_returns_notice_not_traceback(self) -> None:
        graph = self.graph()
        self.assertEqual(graph["boards"], [])
        self.assertEqual(graph["tasks"], [])
        self.assertIn("No kanban boards", graph["notice"])
        self.assertIn(str(self.tmp), graph["notice"])

    def test_boards_route_without_boards_returns_notice(self) -> None:
        with patch.object(self.api, "_boards", return_value=[]):
            out = self.api.list_boards(include_archived_boards=False)
        self.assertEqual(out["boards"], [])
        self.assertIn("No kanban boards", out["notice"])

    def test_graph_with_empty_database_has_no_tasks_and_no_traceback(self) -> None:
        empty = make_empty_board_db(self.tmp / "kanban" / "boards" / "empty" / "kanban.db", "empty")
        graph = self.graph(self.board, empty)
        self.assertEqual([b["slug"] for b in graph["boards"]], ["demo"])
        self.assertEqual(len(graph["tasks"]), 4)

    def test_unknown_board_slug_is_404_not_default(self) -> None:
        with patch.object(self.api, "_boards", return_value=[self.board]):
            with self.assertRaises(self.api.HTTPException) as cm:
                self.api.get_graph(board=["nope"], focus=[], hide=[], include_archived=False,
                                   include_archived_boards=False)
        self.assertEqual(cm.exception.status_code, 404)
        self.assertIn("unknown board", cm.exception.detail)

    def test_empty_board_slug_is_400_not_all_boards(self) -> None:
        for value in ([""], [","], ["  "]):
            with patch.object(self.api, "_boards", return_value=[self.board]):
                with self.assertRaises(self.api.HTTPException) as cm:
                    self.api.get_graph(board=value, focus=[], hide=[], include_archived=False,
                                       include_archived_boards=False)
            self.assertEqual(cm.exception.status_code, 400)
            self.assertIn("must not be empty", cm.exception.detail)

    def test_boards_uses_kanban_home_and_hermes_db_pin(self) -> None:
        root = self.tmp / "kh"
        root.mkdir()
        default_db = root / "kanban.db"
        make_board_db(default_db, "default")
        pinned = root / "pinned.db"
        make_board_db(pinned, "default")
        fake = SimpleNamespace(
            kanban_home=lambda: root,
            list_boards=lambda include_archived: [{"slug": "default", "name": "Default", "db_path": str(default_db)}],
        )
        with patch.object(self.api, "kanban_db", fake), \
                patch.dict(os.environ, {"HERMES_KANBAN_DB": str(pinned)}):
            boards = self.api._boards()
        self.assertEqual([(b.slug, b.db) for b in boards], [("default", pinned)])


if __name__ == "__main__":
    unittest.main()
