"""create initial Book Warm tables

Revision ID: 4caf447d5a04
Revises: 
Create Date: 2026-11-30 08:33:51.347553
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = '4caf447d5a04'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'books',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('title', sa.VARCHAR(length=255), nullable=False),
        sa.Column('author', sa.VARCHAR(length=255), nullable=True),
        sa.Column('file_path', sa.Text(), nullable=False),
        sa.Column('total_pages', sa.Integer(), nullable=True),
        sa.Column('current_page', sa.Integer(), server_default=sa.text('1'), nullable=False),
        sa.Column('current_chapter_id', sa.UUID(), nullable=True),
        sa.Column('listening_chapter_id', sa.UUID(), nullable=True),
        sa.Column('listening_position_seconds', sa.Float(), server_default=sa.text('0'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_table(
        'chapters',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('book_id', sa.UUID(), nullable=False),
        sa.Column('title', sa.VARCHAR(length=255), nullable=False),
        sa.Column('chapter_number', sa.Integer(), nullable=False),
        sa.Column('start_page', sa.Integer(), nullable=True),
        sa.Column('end_page', sa.Integer(), nullable=True),
        sa.Column('extracted_text', sa.Text(), nullable=True),
        sa.Column('processing_status', sa.VARCHAR(length=20), server_default=sa.text("'pending'"), nullable=False),
        sa.Column('total_chunks', sa.Integer(), server_default=sa.text('0'), nullable=False),
        sa.Column('processed_chunks', sa.Integer(), server_default=sa.text('0'), nullable=False),
        sa.ForeignKeyConstraint(['book_id'], ['books.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('book_id', 'chapter_number', name='uq_book_chapter_number'),
    )
    op.create_index('ix_chapters_book_id', 'chapters', ['book_id'], unique=False)
    op.create_table(
        'chapter_insights',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('chapter_id', sa.UUID(), nullable=False),
        sa.Column('summary', sa.Text(), nullable=True),
        sa.Column('key_points', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column('concepts', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column('takeaways', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column('saved_explanations', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['chapter_id'], ['chapters.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('chapter_id'),
    )
    op.create_foreign_key('fk_books_current_chapter_id', 'books', 'chapters', ['current_chapter_id'], ['id'], ondelete='SET NULL')
    op.create_foreign_key('fk_books_listening_chapter_id', 'books', 'chapters', ['listening_chapter_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    op.drop_constraint('fk_books_listening_chapter_id', 'books', type_='foreignkey')
    op.drop_constraint('fk_books_current_chapter_id', 'books', type_='foreignkey')
    op.drop_table('chapter_insights')
    op.drop_index('ix_chapters_book_id', table_name='chapters')
    op.drop_table('chapters')
    op.drop_table('books')
