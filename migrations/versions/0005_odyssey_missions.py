
"""Add Odyssey mission management and administrator roles."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from alembic import op

revision = "0005_odyssey_missions"
down_revision = "0004_agent_chat_history"
branch_labels = None
depends_on = None


def upgrade() -> None:

    # 1. Add user role
    op.add_column(
        "users",
        sa.Column(
            "role",
            sa.Text(),
            server_default="learner",
            nullable=False,
        ),
    )

    op.create_check_constraint(
        "ck_users_role",
        "users",
        "role IN ('learner', 'admin')",
    )

    # 2. Mission master
    op.create_table(
        "missions",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("mission_no", sa.Integer(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("requirements", sa.Text(), nullable=False),
        sa.Column(
            "evaluation_criteria",
            postgresql.JSONB(),
            nullable=False,
        ),
        sa.Column("start_week", sa.Integer(), nullable=False),
        sa.Column("end_week", sa.Integer(), nullable=False),
        sa.Column("knowledge_file", sa.Text(), nullable=True),
        sa.Column(
            "status",
            sa.Text(),
            server_default="draft",
            nullable=False,
        ),
        sa.Column("created_by", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "mission_no",
            name="uq_missions_mission_no",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.id"],
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint(
            "mission_no BETWEEN 1 AND 4",
            name="ck_missions_mission_no",
        ),
        sa.CheckConstraint(
            "start_week = mission_no * 2 - 1 "
            "AND end_week = mission_no * 2",
            name="ck_missions_weeks",
        ),
        sa.CheckConstraint(
            "status IN ('draft', 'published', 'archived')",
            name="ck_missions_status",
        ),
    )

    # 3. Mission submissions
    op.create_table(
        "mission_submissions",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("mission_id", sa.Text(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("github_url", sa.Text(), nullable=False),
        sa.Column("commit_sha", sa.Text(), nullable=True),
        sa.Column("explanation", sa.Text(), nullable=True),
        sa.Column(
            "attempt_no",
            sa.Integer(),
            server_default="1",
            nullable=False,
        ),
        sa.Column(
            "status",
            sa.Text(),
            server_default="submitted",
            nullable=False,
        ),
        sa.Column(
            "submitted_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["mission_id"],
            ["missions.id"],
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            ondelete="RESTRICT",
        ),
        sa.UniqueConstraint(
            "mission_id",
            "user_id",
            "attempt_no",
            name="uq_mission_submission_attempt",
        ),
        sa.CheckConstraint(
            "attempt_no >= 1",
            name="ck_mission_submissions_attempt",
        ),
        sa.CheckConstraint(
            "status IN ("
            "'submitted', 'evaluating', 'evaluated', "
            "'evaluation_failed', 'revision_required', 'completed'"
            ")",
            name="ck_mission_submissions_status",
        ),
    )

    op.create_index(
        "ix_mission_submissions_user_id",
        "mission_submissions",
        ["user_id"],
    )

    # 4. AI evaluation results
    op.create_table(
        "mission_evaluations",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("submission_id", sa.Text(), nullable=False),
        sa.Column("github_analysis_id", sa.Text(), nullable=True),
        sa.Column("total_score", sa.Numeric(5, 2), nullable=False),
        sa.Column(
            "criteria_scores",
            postgresql.JSONB(),
            nullable=False,
        ),
        sa.Column("strengths", sa.Text(), nullable=False),
        sa.Column("weaknesses", sa.Text(), nullable=False),
        sa.Column("recommendations", sa.Text(), nullable=False),
        sa.Column("ai_model", sa.Text(), nullable=False),
        sa.Column(
            "evaluated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["submission_id"],
            ["mission_submissions.id"],
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["github_analysis_id"],
            ["github_analysis_runs.id"],
            ondelete="SET NULL",
        ),
        sa.CheckConstraint(
            "total_score BETWEEN 0 AND 100",
            name="ck_mission_evaluations_score",
        ),
    )

    op.create_index(
        "ix_mission_evaluations_submission_id",
        "mission_evaluations",
        ["submission_id"],
    )

    # 5. Administrator comments
    op.create_table(
        "mission_comments",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("submission_id", sa.Text(), nullable=False),
        sa.Column("admin_id", sa.Text(), nullable=False),
        sa.Column("comment", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["submission_id"],
            ["mission_submissions.id"],
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["admin_id"],
            ["users.id"],
            ondelete="RESTRICT",
        ),
    )

    op.create_index(
        "ix_mission_comments_submission_id",
        "mission_comments",
        ["submission_id"],
    )


def downgrade() -> None:

    op.drop_index(
        "ix_mission_comments_submission_id",
        table_name="mission_comments",
    )
    op.drop_table("mission_comments")

    op.drop_index(
        "ix_mission_evaluations_submission_id",
        table_name="mission_evaluations",
    )
    op.drop_table("mission_evaluations")

    op.drop_index(
        "ix_mission_submissions_user_id",
        table_name="mission_submissions",
    )
    op.drop_table("mission_submissions")

    op.drop_table("missions")

    op.drop_constraint(
        "ck_users_role",
        "users",
        type_="check",
    )
    op.drop_column("users", "role")
