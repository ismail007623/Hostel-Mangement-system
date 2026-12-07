"""Admin settings schemas (Phase 10).

Every section update is partial: only the fields sent are changed,
so one section's Save can never reset another section's values.
"""

from pydantic import BaseModel, Field, model_validator

from app.schemas.common import PHONE_PATTERN

EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
URL_PATTERN = r"^https?://\S+$"

PAYMENT_METHODS = ("Cash", "Bank", "Easypaisa", "JazzCash")


class GeneralSettingsUpdate(BaseModel):
    """Public hostel information."""

    name: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    address: str | None = Field(default=None, max_length=500)
    contact_phone: str | None = Field(default=None, pattern=PHONE_PATTERN)
    whatsapp_number: str | None = Field(default=None, pattern=PHONE_PATTERN)
    email: str | None = Field(default=None, pattern=EMAIL_PATTERN)
    logo_url: str | None = Field(default=None, max_length=500, pattern=URL_PATTERN)
    facilities: list[str] | None = Field(default=None, max_length=30)
    image_urls: list[str] | None = Field(default=None, max_length=10)

    @model_validator(mode="after")
    def _check_lists(self):
        """Facilities are short labels; photo links must be URLs."""
        import re

        for item in self.facilities or []:
            if len(item) > 100 or not item.strip():
                raise ValueError("Each facility must be 1-100 characters")
        for item in self.image_urls or []:
            if not re.fullmatch(URL_PATTERN, item):
                raise ValueError("Each photo link must start with http:// or https://")
        return self


class RentSettingsUpdate(BaseModel):
    """Rent and billing defaults. Rent duration stays fixed at 30 days."""

    default_monthly_rent: int | None = Field(default=None, ge=1, le=1000000)
    grace_days: int | None = Field(default=None, ge=0, le=30)
    default_ac_amount: int | None = Field(default=None, ge=0, le=1000000)
    default_cooler_amount: int | None = Field(default=None, ge=0, le=1000000)
    default_geyser_amount: int | None = Field(default=None, ge=0, le=1000000)


class SecuritySettingsUpdate(BaseModel):
    """Security deposit and notice period."""

    security_standard: int | None = Field(default=None, ge=0, le=10000000)
    notice_period_days: int | None = Field(default=None, ge=0, le=90)
    checkout_rules: str | None = Field(default=None, max_length=5000)
    refund_policy: str | None = Field(default=None, max_length=5000)
    deduction_policy: str | None = Field(default=None, max_length=5000)
    final_month_policy: str | None = Field(default=None, max_length=5000)


class PoliciesUpdate(BaseModel):
    """Hostel rules and policies shown on the website and portal."""

    rules_text: str | None = Field(default=None, max_length=5000)
    admission_requirements: str | None = Field(default=None, max_length=5000)
    payment_policy: str | None = Field(default=None, max_length=5000)
    notice_policy: str | None = Field(default=None, max_length=5000)
    security_terms: str | None = Field(default=None, max_length=5000)
    hostel_timings: str | None = Field(default=None, max_length=5000)


class PaymentAccountUpdate(BaseModel):
    """One payment method's account details."""

    method: str
    account_title: str | None = Field(default=None, max_length=200)
    provider_name: str | None = Field(default=None, max_length=200)
    account_number: str | None = Field(default=None, max_length=100)
    wallet_number: str | None = Field(default=None, pattern=PHONE_PATTERN)
    instructions: str | None = Field(default=None, max_length=2000)
    is_active: bool | None = None

    @model_validator(mode="after")
    def _check_method(self):
        """Only the four supported methods exist."""
        if self.method not in PAYMENT_METHODS:
            raise ValueError(f"Unsupported payment method: {self.method}")
        return self


class PaymentAccountsUpdate(BaseModel):
    """The whole Payment Methods section, saved in one go."""

    accounts: list[PaymentAccountUpdate] = Field(min_length=1, max_length=4)

    @model_validator(mode="after")
    def _unique_methods(self):
        """One account per method."""
        methods = [a.method for a in self.accounts]
        if len(methods) != len(set(methods)):
            raise ValueError("Each payment method can appear only once")
        return self


class AccountUpdate(BaseModel):
    """The admin's own name and login phone. A phone change needs the
    current password, because the phone is the login identity."""

    full_name: str | None = Field(default=None, min_length=3, max_length=200)
    phone: str | None = Field(default=None, pattern=PHONE_PATTERN)
    current_password: str | None = Field(default=None, min_length=1, max_length=128)
