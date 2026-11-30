"""Link attachments to board posts."""

import sqlalchemy as sa
from alembic import op

revision = "0008_board_attachments"
down_revision = "0007_mission_attachments"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "board_attachments",
        sa.Column(
            "attachment_id",
            sa.Text(),
            sa.ForeignKey("attachments.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "post_id",
            sa.Text(),
            sa.ForeignKey("board_posts.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("slot", sa.Integer(), nullable=False),
        sa.CheckConstraint("slot IN (1, 2)", name="ck_board_attachments_slot"),
        sa.UniqueConstraint("post_id", "slot", name="uq_board_attachments_slot"),
    )
    op.create_index("ix_board_attachments_post_id", "board_attachments", ["post_id"])


def downgrade() -> None:
    op.drop_index("ix_board_attachments_post_id", table_name="board_attachments")
    op.drop_table("board_attachments")
