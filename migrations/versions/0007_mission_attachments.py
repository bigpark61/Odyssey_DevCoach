"""Add mission attachment metadata."""

import sqlalchemy as sa
from alembic import op

revision = "0007_mission_attachments"
down_revision = "0006_community_board"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "attachments",
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column("user_id", sa.Text(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column(
            "mission_id", sa.Text(), sa.ForeignKey("missions.id", ondelete="CASCADE")
        ),
        sa.Column(
            "submission_id",
            sa.Text(),
            sa.ForeignKey("mission_submissions.id", ondelete="CASCADE"),
        ),
        sa.Column("category", sa.Text(), nullable=False),
        sa.Column("original_filename", sa.Text(), nullable=False),
        sa.Column("object_key", sa.Text(), nullable=False),
        sa.Column("bucket_name", sa.Text(), nullable=False),
        sa.Column("content_type", sa.Text(), nullable=False),
        sa.Column("file_size", sa.BigInteger(), nullable=False),
        sa.Column("checksum", sa.Text(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("bucket_name", "object_key"),
        sa.CheckConstraint("file_size >= 0", name="ck_attachments_file_size"),
    )
    op.create_index(
        "uq_attachments_mission_file",
        "attachments",
        ["mission_id"],
        unique=True,
        postgresql_where=sa.text("category = 'missions'"),
    )


def downgrade() -> None:
    op.drop_index("uq_attachments_mission_file", table_name="attachments")
    op.drop_table("attachments")
