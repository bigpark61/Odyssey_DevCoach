"""Add announcements and community board posts."""

import sqlalchemy as sa
from alembic import op

revision = "0006_community_board"
down_revision = "0005_odyssey_missions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "board_posts",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("category", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("author_id", sa.Text(), nullable=False),
        sa.Column("created_at", sa.Text(), nullable=False),
        sa.Column("updated_at", sa.Text(), nullable=False),
        sa.CheckConstraint(
            "category IN ('announcement', 'community')",
            name="ck_board_posts_category",
        ),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_board_posts_category_created_at",
        "board_posts",
        ["category", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_board_posts_category_created_at", table_name="board_posts")
    op.drop_table("board_posts")
