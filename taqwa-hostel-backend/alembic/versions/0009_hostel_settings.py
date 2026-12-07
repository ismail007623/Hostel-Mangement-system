"""Migration 0009: hostel settings expansion.

Adds the General / Rent / Security / Policy settings columns to the
hostel row, backfills the facilities list the landing page already
shows, and creates two new tables: hostel_payment_accounts (one
account per payment method, with an active flag) and
setting_audit_logs (who changed which setting, old and new value).
"""

import json

from alembic import op
import sqlalchemy as sa


revision = "0009_hostel_settings"
down_revision = "0008_profile_edit_review"
branch_labels = None
depends_on = None

DEFAULT_FACILITIES = [
    "WiFi",
    "Fridge",
    "Gas cylinder per portion",
    "Carpeted rooms",
    "Fan",
    "Bed + mattress",
    "Attached bath",
    "Cleaning twice a week",
    "Rooftop drying",
    "Bike parking",
    "Guard",
    "Gate 6:00 AM – 12:00 AM + night gate",
]


def upgrade() -> None:
    """Add settings columns, backfill facilities, create the tables."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {c["name"] for c in inspector.get_columns("hostels")}
    with op.batch_alter_table("hostels", schema=None) as batch_op:
        if "description" not in existing:
            batch_op.add_column(sa.Column("description", sa.Text(), nullable=True))
        if "email" not in existing:
            batch_op.add_column(sa.Column("email", sa.String(length=200), nullable=True))
        if "whatsapp_number" not in existing:
            batch_op.add_column(sa.Column("whatsapp_number", sa.String(length=20), nullable=True))
        if "logo_url" not in existing:
            batch_op.add_column(sa.Column("logo_url", sa.String(length=500), nullable=True))
        if "facilities" not in existing:
            batch_op.add_column(sa.Column("facilities", sa.Text(), nullable=True))
        if "image_urls" not in existing:
            batch_op.add_column(sa.Column("image_urls", sa.Text(), nullable=True))
        if "default_monthly_rent" not in existing:
            batch_op.add_column(sa.Column("default_monthly_rent", sa.Integer(), nullable=False, server_default="8000"))
        if "notice_period_days" not in existing:
            batch_op.add_column(sa.Column("notice_period_days", sa.Integer(), nullable=False, server_default="30"))
        if "default_ac_amount" not in existing:
            batch_op.add_column(sa.Column("default_ac_amount", sa.Integer(), nullable=False, server_default="0"))
        if "default_cooler_amount" not in existing:
            batch_op.add_column(sa.Column("default_cooler_amount", sa.Integer(), nullable=False, server_default="0"))
        if "default_geyser_amount" not in existing:
            batch_op.add_column(sa.Column("default_geyser_amount", sa.Integer(), nullable=False, server_default="0"))
        if "rules_text" not in existing:
            batch_op.add_column(sa.Column("rules_text", sa.Text(), nullable=True))
        if "admission_requirements" not in existing:
            batch_op.add_column(sa.Column("admission_requirements", sa.Text(), nullable=True))
        if "payment_policy" not in existing:
            batch_op.add_column(sa.Column("payment_policy", sa.Text(), nullable=True))
        if "notice_policy" not in existing:
            batch_op.add_column(sa.Column("notice_policy", sa.Text(), nullable=True))
        if "security_terms" not in existing:
            batch_op.add_column(sa.Column("security_terms", sa.Text(), nullable=True))
        if "hostel_timings" not in existing:
            batch_op.add_column(sa.Column("hostel_timings", sa.Text(), nullable=True))
        if "checkout_rules" not in existing:
            batch_op.add_column(sa.Column("checkout_rules", sa.Text(), nullable=True))
        if "refund_policy" not in existing:
            batch_op.add_column(sa.Column("refund_policy", sa.Text(), nullable=True))
        if "deduction_policy" not in existing:
            batch_op.add_column(sa.Column("deduction_policy", sa.Text(), nullable=True))
        if "final_month_policy" not in existing:
            batch_op.add_column(sa.Column("final_month_policy", sa.Text(), nullable=True))
    # Backfill the facilities list the landing page already shows, so
    # the admin sees the current list in Settings instead of a blank.
    hostels = sa.table("hostels", sa.column("id"), sa.column("facilities"))
    bind.execute(
        hostels.update()
        .where(hostels.c.facilities.is_(None))
        .values(facilities=json.dumps(DEFAULT_FACILITIES))
    )
    # 0001_baseline builds all tables from the current models, so on a
    # fresh database these tables already exist — only create them
    # when they are missing (same pattern as migration 0007).
    tables = set(inspector.get_table_names())
    if "hostel_payment_accounts" not in tables:
        op.create_table(
            "hostel_payment_accounts",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("hostel_id", sa.Integer(), sa.ForeignKey("hostels.id"), nullable=False, index=True),
            sa.Column("method", sa.String(length=20), nullable=False),
            sa.Column("account_title", sa.String(length=200), nullable=True),
            sa.Column("provider_name", sa.String(length=200), nullable=True),
            sa.Column("account_number", sa.String(length=100), nullable=True),
            sa.Column("wallet_number", sa.String(length=20), nullable=True),
            sa.Column("instructions", sa.Text(), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.UniqueConstraint("hostel_id", "method", name="uq_payment_account_hostel_method"),
        )
    if "setting_audit_logs" not in tables:
        op.create_table(
            "setting_audit_logs",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("hostel_id", sa.Integer(), sa.ForeignKey("hostels.id"), nullable=False, index=True),
            sa.Column("admin_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("section", sa.String(length=50), nullable=False),
            sa.Column("field", sa.String(length=100), nullable=False),
            sa.Column("old_value", sa.Text(), nullable=True),
            sa.Column("new_value", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )


def downgrade() -> None:
    """Drop the tables and the settings columns."""
    op.drop_table("setting_audit_logs")
    op.drop_table("hostel_payment_accounts")
    with op.batch_alter_table("hostels", schema=None) as batch_op:
        batch_op.drop_column("final_month_policy")
        batch_op.drop_column("deduction_policy")
        batch_op.drop_column("refund_policy")
        batch_op.drop_column("checkout_rules")
        batch_op.drop_column("hostel_timings")
        batch_op.drop_column("security_terms")
        batch_op.drop_column("notice_policy")
        batch_op.drop_column("payment_policy")
        batch_op.drop_column("admission_requirements")
        batch_op.drop_column("rules_text")
        batch_op.drop_column("default_geyser_amount")
        batch_op.drop_column("default_cooler_amount")
        batch_op.drop_column("default_ac_amount")
        batch_op.drop_column("notice_period_days")
        batch_op.drop_column("default_monthly_rent")
        batch_op.drop_column("image_urls")
        batch_op.drop_column("facilities")
        batch_op.drop_column("logo_url")
        batch_op.drop_column("whatsapp_number")
        batch_op.drop_column("email")
        batch_op.drop_column("description")
