"""Migration 0007: payment references, audit fields and reversals.

Revision ID: 0007_payment_receipts_reversals
Revises: 0006_rent_adjustments
"""

import sqlalchemy as sa
from alembic import op

revision = "0007_payment_receipts_reversals"
down_revision = "0006_rent_adjustments"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add reference/source/audit columns to payments and the
    payment_reversals table. Existing rows are backfilled: a stable
    reference from the row id, source from whether the payment came
    in with a screenshot, and reviewed_at from created_at for rows
    that are no longer pending."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c["name"] for c in inspector.get_columns("payments")}
    new_cols = [
        ("reference", sa.String(30), None),
        ("source", sa.String(20), None),
        ("transaction_ref", sa.String(100), None),
        ("method_detail", sa.String(100), None),
        ("remarks", sa.String(500), None),
        ("balance_after", sa.Integer(), None),
        ("reviewed_at", sa.DateTime(timezone=True), None),
        ("reversed_by", sa.Integer(), None),
        ("reversed_at", sa.DateTime(timezone=True), None),
        ("reversal_reason", sa.String(500), None),
    ]
    for name, col_type, _default in new_cols:
        if name not in cols:
            op.add_column("payments", sa.Column(name, col_type, nullable=True))
    tables = set(inspector.get_table_names())
    if "payment_reversals" not in tables:
        op.create_table(
            "payment_reversals",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("payment_id", sa.Integer(), sa.ForeignKey("payments.id"), nullable=False, unique=True),
            sa.Column("hostel_id", sa.Integer(), sa.ForeignKey("hostels.id"), nullable=False),
            sa.Column("amount", sa.Integer(), nullable=False),
            sa.Column("reason", sa.String(500), nullable=False),
            sa.Column("reversed_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_index("ix_payment_reversals_payment", "payment_reversals", ["payment_id"])

    # Backfill in Python (dialect-safe): reference from the row id,
    # source from the screenshot, reviewed_at for decided rows.
    conn = op.get_bind()
    payments = sa.table(
        "payments",
        sa.column("id", sa.Integer),
        sa.column("reference", sa.String),
        sa.column("source", sa.String),
        sa.column("status", sa.String),
        sa.column("screenshot_url", sa.String),
        sa.column("reviewed_at", sa.DateTime(timezone=True)),
        sa.column("created_at", sa.DateTime(timezone=True)),
    )
    rows = conn.execute(sa.select(payments.c.id, payments.c.status, payments.c.screenshot_url, payments.c.created_at)).fetchall()
    for row_id, status, screenshot_url, created_at in rows:
        source = "resident" if screenshot_url else "admin"
        reviewed = created_at if status != "pending" else None
        conn.execute(
            payments.update()
            .where(payments.c.id == row_id)
            .values(reference=f"PAY-{row_id:06d}", source=source, reviewed_at=reviewed)
        )
    existing_indexes = {i["name"] for i in inspector.get_indexes("payments")}
    if "uq_payments_reference" not in existing_indexes:
        op.create_index("uq_payments_reference", "payments", ["reference"], unique=True)


def downgrade() -> None:
    """Drop the reversals table, the reference index and the columns.

    Note: on a database built fresh from 0001, the payments table
    already carries the model's plain index ix_payments_reference
    (0001 creates tables from the current metadata), so that index
    must go first or SQLite refuses to drop the column.
    """
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "payment_reversals" in set(inspector.get_table_names()):
        op.drop_table("payment_reversals")
    existing_indexes = {i["name"] for i in inspector.get_indexes("payments")}
    if "uq_payments_reference" in existing_indexes:
        op.drop_index("uq_payments_reference", "payments")
    if "ix_payments_reference" in existing_indexes:
        op.drop_index("ix_payments_reference", "payments")
    cols = {c["name"] for c in inspector.get_columns("payments")}
    to_drop = [
        name
        for name in (
            "reference",
            "source",
            "transaction_ref",
            "method_detail",
            "remarks",
            "balance_after",
            "reviewed_at",
            "reversed_by",
            "reversed_at",
            "reversal_reason",
        )
        if name in cols
    ]
    if to_drop:
        # Batch mode: SQLite cannot drop a column that carries a
        # foreign key (reversed_by -> users on a fresh database,
        # where 0001 built the table from the current model).
        with op.batch_alter_table("payments") as batch_op:
            for name in to_drop:
                batch_op.drop_column(name)
