"""persist page and segment for exact listening resume

Revision ID: 9f2c1d7a4b61
Revises: 4caf447d5a04
Create Date: 2026-11-30 18:10:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "9f2c1d7a4b61"
down_revision: Union[str, Sequence[str], None] = "4caf447d5a04"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("books", sa.Column("listening_page_number", sa.Integer(), nullable=True))
    op.add_column("books", sa.Column("listening_chunk_index", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("books", "listening_chunk_index")
    op.drop_column("books", "listening_page_number")
