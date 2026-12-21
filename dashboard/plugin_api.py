"""kanban-graph backend, mounted at /api/plugins/kanban-graph/.

GET /boards lists boards, GET /graph returns the laid-out dependency graph across one, several or all
boards, with run history and the live worker session for running tasks. Both routes return buffered JSON.
Read-only throughout: every DB is opened with mode=ro.
"""

from __future__ import annotations

import importlib.util
import sqlite3
import sys
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query

from hermes_cli import kanban_db
from hermes_constants import get_default_hermes_root

router = APIRouter()


def _load_model():
    # The dashboard imports this file by path, so its sibling is not on sys.path.
    name = "hermes_dashboard_plugin_kanban_graph_model"
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name("graph_model.py"))
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


gm = _load_model()

def _boards(include_archived_boards: bool = False) -> list:
    out = []
    for meta in kanban_db.list_boards(include_archived=include_archived_boards):
        db = Path(kanban_db.kanban_db_path(meta["slug"]))
        if db.exists():
            out.append(gm.Board(slug=meta["slug"], name=meta.get("name") or meta["slug"], db=db))
    return out


def _split(values: list[str]) -> set[str]:
    return {s.strip() for v in values for s in v.split(",") if s.strip()}


def _board_cursor(db: Path) -> int:
    try:
        return gm.latest_event_id(db)
    except sqlite3.Error:
        return 0


@router.get("/boards")
def list_boards(include_archived_boards: bool = Query(False)):
    rows = [{"slug": b.slug, "name": b.name, "cursor": _board_cursor(b.db)}
            for b in _boards(include_archived_boards)]
    return {"boards": rows}


@router.get("/graph")
def get_graph(
    board: list[str] = Query(default_factory=list, description="Board slug, repeatable; omit for all boards"),
    focus: list[str] = Query(default_factory=list, description="Keep tasks in these statuses plus their lineage"),
    hide: list[str] = Query(default_factory=list, description="Drop tasks in these statuses"),
    include_archived: bool = Query(False),
    include_archived_boards: bool = Query(False),
):
    known = _boards(include_archived_boards)
    wanted = _split(board)
    if wanted:
        missing = wanted - {b.slug for b in known}
        if missing:
            raise HTTPException(status_code=404, detail=f"unknown board(s): {', '.join(sorted(missing))}")
        known = [b for b in known if b.slug in wanted]
    graph = gm.build(known, root=get_default_hermes_root(), include_archived=include_archived,
                     hide=_split(hide), focus=_split(focus))
    graph["cursors"] = {b.slug: _board_cursor(b.db) for b in known}
    return graph
