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


def _kanban_root() -> Path:
    """Kanban home exactly as hermes kanban resolves it: HERMES_KANBAN_HOME, else the Hermes root
    (never a profile's HERMES_HOME — boards are shared across profiles by design)."""
    try:
        return Path(kanban_db.kanban_home())
    except Exception:
        return get_default_hermes_root()


def _boards(include_archived_boards: bool = False) -> list:
    entries = kanban_db.list_boards(include_archived=include_archived_boards)
    return gm.resolve_boards(entries, root=_kanban_root())


def _split(values: list[str]) -> set[str]:
    return {s.strip() for v in values for s in v.split(",") if s.strip()}


def _board_cursor(db: Path) -> int:
    try:
        return gm.latest_event_id(db)
    except sqlite3.Error:
        return 0


@router.get("/boards")
def list_boards(include_archived_boards: bool = Query(False)):
    boards = _boards(include_archived_boards)
    rows = [{"slug": b.slug, "name": b.name, "cursor": _board_cursor(b.db)} for b in boards]
    out = {"boards": rows}
    notice = gm.board_notice(_kanban_root(), boards)
    if notice:
        out["notice"] = notice
    return out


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
    if board and not wanted:
        raise HTTPException(status_code=400, detail="board slug must not be empty")
    if wanted:
        missing = wanted - {b.slug for b in known}
        if missing:
            raise HTTPException(status_code=404, detail=f"unknown board(s): {', '.join(sorted(missing))}")
        known = [b for b in known if b.slug in wanted]
    graph = gm.build(known, root=get_default_hermes_root(), include_archived=include_archived,
                     hide=_split(hide), focus=_split(focus))
    graph["cursors"] = {b.slug: _board_cursor(b.db) for b in known}
    notice = gm.board_notice(_kanban_root(), known)
    if notice:
        graph["notice"] = notice
    return graph
