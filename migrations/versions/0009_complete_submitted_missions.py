"""Treat submitted mission work as completed.

Mission submission now completes the mission directly, so existing
submissions still waiting for the old learner completion step are completed.
"""

from alembic import op

revision = "0009_complete_submitted_missions"
down_revision = "0008_board_attachments"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        "UPDATE mission_submissions SET status='completed' WHERE status='submitted'"
    )


def downgrade() -> None:
    # Irreversible data change: completed rows that came from submissions
    # cannot be told apart from ones completed through the old flow.
    pass
