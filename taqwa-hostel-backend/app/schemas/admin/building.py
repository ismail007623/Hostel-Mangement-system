"""Admin schemas for buildings, portions, rooms, and seats."""

from datetime import date

from pydantic import BaseModel, Field


class BuildingCreate(BaseModel):
    """Create a building."""

    name: str = Field(min_length=1, max_length=200)


class BuildingUpdate(BaseModel):
    """Rename a building (duplicate names are rejected)."""

    name: str = Field(min_length=1, max_length=200)


class PortionCreate(BaseModel):
    """Create a portion inside a building. Portion is optional."""

    name: str = Field(min_length=1, max_length=200)


class RoomCreate(BaseModel):
    """Create a room. Seats are auto-created: from seat_count when set
    (any capacity 1-12), otherwise from room_type (2/3/4). room_type
    is the display label (e.g. "4-seater"); when seat_count is given
    without a room_type the label is derived from it."""

    room_number: str = Field(min_length=1, max_length=50)
    room_type: str | None = Field(default=None, min_length=1, max_length=20)
    seat_count: int | None = Field(default=None, ge=1, le=12)
    default_rent: int | None = Field(default=None, ge=0)
    portion_id: int | None = Field(default=None)
    # What is installed in the room (AC / cooler / geyser). Room
    # property only — it never auto-charges residents; extra charges
    # stay per-resident.
    has_ac: bool = False
    has_cooler: bool = False
    has_geyser: bool = False


class RoomCreateFlexible(BaseModel):
    """Create a room with an OPTIONAL building.

    When building_id is blank: if exactly one building exists it is
    used; when no building exists a "Main Building" is auto-created
    and used. (When several buildings exist, a building is required.)
    Capacity works like RoomCreate: seat_count (1-12) wins, otherwise
    room_type (2/3/4) decides.
    """

    room_number: str = Field(min_length=1, max_length=50)
    room_type: str | None = Field(default=None, min_length=1, max_length=20)
    seat_count: int | None = Field(default=None, ge=1, le=12)
    default_rent: int | None = Field(default=None, ge=0)
    building_id: int | None = Field(default=None)
    portion_id: int | None = Field(default=None)
    has_ac: bool = False
    has_cooler: bool = False
    has_geyser: bool = False


class RoomUpdate(BaseModel):
    """Edit a room: number, type/capacity, default rent and/or portion.
    No floor field. Changing the capacity grows seats or shrinks only
    vacant ones (see building_service.update_room)."""

    room_number: str | None = Field(default=None, min_length=1, max_length=50)
    room_type: str | None = Field(default=None, min_length=1, max_length=20)
    seat_count: int | None = Field(default=None, ge=1, le=12)
    default_rent: int | None = Field(default=None, ge=0)
    portion_id: int | None = None
    has_ac: bool | None = None
    has_cooler: bool | None = None
    has_geyser: bool | None = None


class BuildingResponse(BaseModel):
    """A building row."""

    id: int
    hostel_id: int
    name: str


class RoomResponse(BaseModel):
    """A room row."""

    id: int
    building_id: int
    portion_id: int | None
    room_number: str
    room_type: str


class SeatResponse(BaseModel):
    """A seat row."""

    id: int
    room_id: int
    seat_label: str
    status: str


class DashboardResponse(BaseModel):
    """Admin dashboard counts (legacy subset).

    Prefer ``schemas.admin.dashboard.DashboardResponse`` for the full
    snapshot including finance and attention fields.
    """

    total_residents: int
    total_seats: int
    vacant_seats: int
    occupied_seats: int
    total_buildings: int
    total_rooms: int
