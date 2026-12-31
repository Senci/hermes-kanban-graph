"""kanban-graph: read-only dependency graph of Hermes kanban boards.

The surface is dashboard/plugin_api.py (backend routes) and desktop/plugin.js (desktop page). The
agent half adds no tools or hooks; it only registers the bundled skill, loadable as
skill_view("kanban-graph:board-graph").
"""

from hermes_sdk import Plugin

plugin = Plugin()
plugin.skill("board-graph", "skills/board-graph/SKILL.md")
