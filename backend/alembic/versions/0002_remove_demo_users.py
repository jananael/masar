"""remove demo users

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Their sample applications and history go with them (ON DELETE CASCADE).
    op.execute("DELETE FROM users WHERE demo_expires_at IS NOT NULL")
    op.drop_column("users", "demo_expires_at")
    op.alter_column("users", "password_hash", existing_type=sa.String(255), nullable=False)


def downgrade() -> None:
    # Brings the column back, not the deleted demo users.
    op.alter_column("users", "password_hash", existing_type=sa.String(255), nullable=True)
    op.add_column("users", sa.Column("demo_expires_at", sa.DateTime(timezone=True), nullable=True))
