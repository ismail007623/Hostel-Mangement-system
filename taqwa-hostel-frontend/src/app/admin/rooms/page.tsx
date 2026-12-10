/* Admin rooms: compact room cards -> room view modal.
   No building controls anywhere on this page — rooms are listed for
   the whole hostel (GET /api/v1/admin/rooms) and a new room is created
   without picking a building: the backend uses the only building, or
   auto-creates a "Main Building" when there is none. Room create /
   edit / delete and room view are all proper modal pop-outs (no inline
   forms on the page). Room create: room number + seat count (1-12,
   seats auto-created) + optional default rent. No floor field
   anywhere. Search and availability filters are client-side over the
   loaded page: the backend room list endpoints take no
   search/availability parameter. Summary cards come from the live
   dashboard API. Seat block/unblock and resident transfers use the
   real backend endpoints; blocked seats are grey on the cards. */

"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRightLeft, Ban, BedDouble, BedSingle, Check, DoorOpen, Eye, Pencil, Plus, Trash2, Users } from "lucide-react";
import { api, ApiError, formatRs, unwrapPage, type Page } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { AdminShell } from "@/components/AdminShell";
import PersonCard, { type PersonCardData } from "@/components/PersonCard";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBox,
  IconButton,
  Input,
  Loading,
  MetricCard,
  Modal,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  Toggle,
  Toolbar,
  useToast,
} from "@/components/ui";
import type { ExtraCharge } from "@/components/ExtraCharges";

interface RoomResident {
  id: number;
  full_name: string;
  phone: string;
  monthly_rent: number;
  extras_total: number;
  monthly_total: number;
  seat_id: number | null;
}
interface RoomCard {
  id: number;
  building_id: number;
  portion_id: number | null;
  room_number: string;
  room_type: string;
  seat_count: number | null;
  default_rent: number | null;
  has_ac: boolean;
  has_cooler: boolean;
  has_geyser: boolean;
  building_name: string | null;
  total_seats: number;
  vacant_seats: number;
  occupied_seats: number;
  blocked_seats: number;
  seat_statuses: string[];
  residents: RoomResident[];
}
interface Seat {
  id: number;
  room_id: number;
  seat_label: string;
  status: string;
}
interface RoomDetail extends RoomCard {
  seats: Seat[];
  residents: (RoomResident & { extras?: ExtraCharge[] })[];
}
interface DashboardSummary {
  total_residents: number;
  total_seats: number;
  vacant_seats: number;
  occupied_seats: number;
  total_rooms: number;
}

type AvailabilityFilter = "all" | "vacant" | "full";

type FacilityFilter = "all" | "ac" | "cooler" | "geyser";

const FACILITY_LABELS: Record<Exclude<FacilityFilter, "all">, string> = {
  ac: "AC",
  cooler: "Cooler",
  geyser: "Geyser",
};

function occupancy(room: RoomCard): { status: string; label: string } {
  if (room.vacant_seats === room.total_seats) return { status: "vacant", label: "Vacant" };
  if (room.vacant_seats === 0) return { status: "occupied", label: "Full" };
  return { status: "active", label: "Partly occupied" };
}

function validAvailability(v: string | null): AvailabilityFilter {
  return v === "vacant" || v === "full" ? v : "all";
}

function AdminRoomsPageContent() {
  const { t } = useLang();
  const toast = useToast();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [rooms, setRooms] = useState<RoomCard[]>([]);
  const [roomsPage, setRoomsPage] = useState<Page<RoomCard> | null>(null);
  const [page, setPage] = useState(1);
  const [availability, setAvailability] = useState<AvailabilityFilter>(
    validAvailability(searchParams.get("availability"))
  );

  // Keep the URL in sync so a filtered view stays shareable / refreshable.
  function applyAvailability(v: AvailabilityFilter) {
    setAvailability(v);
    router.replace(v === "all" ? pathname : `${pathname}?availability=${v}`);
  }
  const [person, setPerson] = useState<PersonCardData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<"room" | "edit" | "view" | "transfer" | null>(null);
  const [modalError, setModalError] = useState("");
  const [saving, setSaving] = useState(false);
  const [roomNumber, setRoomNumber] = useState("");
  const [seatCount, setSeatCount] = useState("2");
  const [defaultRent, setDefaultRent] = useState("");
  const [editing, setEditing] = useState<RoomCard | null>(null);
  const [viewing, setViewing] = useState<RoomDetail | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [search, setSearch] = useState("");
  const [facilityFilter, setFacilityFilter] = useState<FacilityFilter>("all");
  const [hasAc, setHasAc] = useState(false);
  const [hasCooler, setHasCooler] = useState(false);
  const [hasGeyser, setHasGeyser] = useState(false);
  const [deletingRoom, setDeletingRoom] = useState<RoomCard | null>(null);
  const [transferResident, setTransferResident] = useState<RoomResident | null>(null);
  const [transferRooms, setTransferRooms] = useState<RoomCard[]>([]);
  const [transferRoomId, setTransferRoomId] = useState("");
  const [transferSeats, setTransferSeats] = useState<Seat[]>([]);
  const [transferSeatId, setTransferSeatId] = useState("");
  const [transferBusy, setTransferBusy] = useState(false);
  const [seatBusy, setSeatBusy] = useState<number | null>(null);

  const loadRooms = useCallback(
    async (p = 1) => {
      try {
        const data = await api<Page<RoomCard>>(`/api/v1/admin/rooms?page=${p}&page_size=20`, { auth: true });
        setRooms(data.items);
        setRoomsPage(data);
        setPage(p);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t.tryAgain);
      }
    },
    [t]
  );

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await api<DashboardSummary>("/api/v1/admin/dashboard", { auth: true }));
    } catch {
      // Summary cards are a nice-to-have; the rooms list still works.
    }
  }, []);

  useEffect(() => {
    loadRooms(1).finally(() => setLoading(false));
    loadSummary();
  }, [loadRooms, loadSummary]);

  const filteredRooms = useMemo(() => {
    // Match the room number the way it is shown on the card ("Room 112"), so
    // typing "Room 112", "room112" or just "112" all find the same room.
    const q = search.trim().toLowerCase().replace(/\s+/g, "");
    let list = rooms;
    if (q) {
      list = list.filter((r) =>
        `room${r.room_number}`.toLowerCase().replace(/\s+/g, "").includes(q)
      );
    }
    if (facilityFilter === "ac") list = list.filter((r) => r.has_ac);
    if (facilityFilter === "cooler") list = list.filter((r) => r.has_cooler);
    if (facilityFilter === "geyser") list = list.filter((r) => r.has_geyser);
    if (availability === "vacant") return list.filter((r) => r.vacant_seats > 0);
    if (availability === "full") return list.filter((r) => r.vacant_seats === 0);
    return list;
  }, [rooms, availability, facilityFilter, search]);

  async function openView(room: RoomCard) {
    try {
      setViewing(await api<RoomDetail>(`/api/v1/admin/rooms/${room.id}`, { auth: true }));
      setModalError("");
      setModal("view");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    }
  }

  async function openPerson(id: number) {
    try {
      setPerson(await api<PersonCardData>(`/api/v1/admin/residents/${id}`, { auth: true }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    }
  }

  function closeModal() {
    setModal(null);
    setModalError("");
    setSaving(false);
  }

  async function createRoom(e: FormEvent) {
    e.preventDefault();
    setModalError("");
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        room_number: roomNumber.trim(),
        seat_count: Number(seatCount),
        has_ac: hasAc,
        has_cooler: hasCooler,
        has_geyser: hasGeyser,
      };
      if (defaultRent.trim()) body.default_rent = Number(defaultRent);
      await api<RoomCard>("/api/v1/admin/rooms", { method: "POST", auth: true, body });
      setRoomNumber("");
      closeModal();
      toast.success(t.saved);
      loadRooms(1);
      loadSummary();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setSaving(false);
    }
  }

  async function editRoom(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setModalError("");
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        room_number: roomNumber.trim(),
        seat_count: Number(seatCount),
        has_ac: hasAc,
        has_cooler: hasCooler,
        has_geyser: hasGeyser,
      };
      if (defaultRent.trim()) body.default_rent = Number(defaultRent);
      await api(`/api/v1/admin/rooms/${editing.id}`, {
        method: "PUT",
        auth: true,
        body,
      });
      closeModal();
      setEditing(null);
      toast.success(t.saved);
      loadRooms(page);
      loadSummary();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(room: RoomCard) {
    setEditing(room);
    setRoomNumber(room.room_number);
    setSeatCount(String(room.seat_count ?? room.total_seats));
    setDefaultRent(room.default_rent ? String(room.default_rent) : "");
    setHasAc(room.has_ac);
    setHasCooler(room.has_cooler);
    setHasGeyser(room.has_geyser);
    setModalError("");
    setModal("edit");
  }

  function startCreateRoom() {
    setRoomNumber("");
    setSeatCount("2");
    setDefaultRent("");
    setHasAc(false);
    setHasCooler(false);
    setHasGeyser(false);
    setModalError("");
    setModal("room");
  }

  async function deleteRoomConfirmed() {
    if (!deletingRoom) return;
    setSaving(true);
    try {
      await api(`/api/v1/admin/rooms/${deletingRoom.id}`, { method: "DELETE", auth: true });
      setDeletingRoom(null);
      toast.success(t.saved);
      loadRooms(page);
      loadSummary();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
      setDeletingRoom(null);
    } finally {
      setSaving(false);
    }
  }

  async function refreshViewing(roomId: number) {
    try {
      setViewing(await api<RoomDetail>(`/api/v1/admin/rooms/${roomId}`, { auth: true }));
    } catch {
      // Keep the old view on a refresh failure.
    }
  }

  async function toggleSeatBlock(seat: Seat, block: boolean) {
    if (!viewing) return;
    setSeatBusy(seat.id);
    try {
      await api(`/api/v1/admin/rooms/${viewing.id}/seats/${seat.id}/${block ? "block" : "unblock"}`, {
        method: "POST",
        auth: true,
      });
      toast.success(t.saved);
      await refreshViewing(viewing.id);
      loadRooms(page);
      loadSummary();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setSeatBusy(null);
    }
  }

  async function openTransfer(res: RoomResident) {
    setTransferResident(res);
    setTransferRoomId("");
    setTransferSeats([]);
    setTransferSeatId("");
    setModalError("");
    try {
      const data = await api<Page<RoomCard>>("/api/v1/admin/rooms?page=1&page_size=100", { auth: true });
      setTransferRooms(unwrapPage(data));
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : t.tryAgain);
    }
    setModal("transfer");
  }

  async function onTransferRoomChange(roomId: string) {
    setTransferRoomId(roomId);
    setTransferSeatId("");
    if (!roomId) {
      setTransferSeats([]);
      return;
    }
    try {
      const seats = await api<Seat[]>(`/api/v1/admin/rooms/${roomId}/seats`, { auth: true });
      setTransferSeats(seats.filter((s) => s.status === "vacant"));
    } catch {
      setTransferSeats([]);
    }
  }

  async function submitTransfer(e: FormEvent) {
    e.preventDefault();
    if (!transferResident || !transferSeatId) return;
    setTransferBusy(true);
    try {
      const updated = await api<PersonCardData>(`/api/v1/admin/residents/${transferResident.id}/transfer`, {
        method: "POST",
        auth: true,
        body: { seat_id: Number(transferSeatId) },
      });
      setModal(null);
      setTransferResident(null);
      toast.success(t.saved);
      setPerson(updated);
      if (viewing) await refreshViewing(viewing.id);
      loadRooms(page);
      loadSummary();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setTransferBusy(false);
    }
  }

  function onCardKeyDown(e: KeyboardEvent, room: RoomCard) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openView(room);
    }
  }

  const totalVacant = rooms.reduce((s, r) => s + r.vacant_seats, 0);

  return (
    <AdminShell>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold leading-tight text-ink sm:text-[30px]">{t.rooms}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Rooms are cards: seats, residents and rent at a glance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon={Plus} onClick={startCreateRoom}>
            Add room
          </Button>
        </div>
      </div>

      {error ? <div className="mb-4"><ErrorBox message={error} /></div> : null}

      {loading ? (
        <Loading label={t.loading} />
      ) : (
        <>
          {summary ? (
            <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
              <MetricCard icon={DoorOpen} label="Total rooms" value={summary.total_rooms} />
              <MetricCard icon={BedSingle} label="Total seats" value={summary.total_seats} />
              <MetricCard icon={Users} label="Occupied seats" value={summary.occupied_seats} />
              <MetricCard icon={BedDouble} label="Vacant seats" value={summary.vacant_seats} tone="success" />
            </div>
          ) : null}

          <Toolbar className="mb-4">
            <SearchInput
              aria-label="Search rooms"
              className="w-full sm:w-56"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search room number…"
            />
            <Select
              aria-label="Availability"
              className="w-full sm:w-56"
              value={availability}
              onChange={(e) => applyAvailability(e.target.value as AvailabilityFilter)}
              options={[
                { value: "all", label: "All rooms" },
                { value: "vacant", label: "Has vacant seats" },
                { value: "full", label: "Fully occupied" },
              ]}
            />
            <Select
              aria-label="Facilities"
              className="w-full sm:w-56"
              value={facilityFilter}
              onChange={(e) => setFacilityFilter(e.target.value as FacilityFilter)}
              options={[
                { value: "all", label: "All facilities" },
                { value: "ac", label: "Has AC" },
                { value: "cooler", label: "Has cooler" },
                { value: "geyser", label: "Has geyser" },
              ]}
            />
            <span className="ml-auto text-sm text-muted">
              {roomsPage?.total ?? rooms.length} rooms · {totalVacant} vacant seats
            </span>
          </Toolbar>

          {rooms.length === 0 ? (
            <EmptyState
              icon={DoorOpen}
              title="No rooms yet"
              description="Add the first room."
              action={<Button icon={Plus} onClick={startCreateRoom}>Add room</Button>}
            />
          ) : filteredRooms.length === 0 ? (
            <EmptyState
              icon={DoorOpen}
              title="No rooms match this filter"
              description="Try a different search or availability filter to see more rooms."
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch("");
                    applyAvailability("all");
                  }}
                >
                  Show all rooms
                </Button>
              }
            />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredRooms.map((r) => {
                  const occ = occupancy(r);
                  return (
                    <Card
                      key={r.id}
                      className="cursor-pointer transition-colors hover:border-brand/40"
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        aria-label={`View Room ${r.room_number}`}
                        onClick={() => openView(r)}
                        onKeyDown={(e) => onCardKeyDown(e, r)}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="flex items-center gap-2">
                            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-active text-brand">
                              <DoorOpen className="h-5 w-5" aria-hidden />
                            </span>
                            <span>
                              <span className="block text-lg font-semibold leading-tight text-ink">
                                Room {r.room_number}
                              </span>
                              <span className="block text-xs text-muted">
                                {r.room_type}
                                {r.default_rent ? ` · ${formatRs(r.default_rent)}/mo` : ""}
                              </span>
                            </span>
                          </span>
                          <span
                            className="flex shrink-0 items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <IconButton
                              label={`View Room ${r.room_number}`}
                              icon={Eye}
                              className="h-9 w-9 border-transparent bg-green-100 text-success hover:bg-green-200"
                              onClick={() => openView(r)}
                            />
                            <IconButton
                              label={`Edit Room ${r.room_number}`}
                              icon={Pencil}
                              className="h-9 w-9 border-transparent bg-green-100 text-success hover:bg-green-200"
                              onClick={() => startEdit(r)}
                            />
                            <IconButton
                              label={`Delete Room ${r.room_number}`}
                              icon={Trash2}
                              className="h-9 w-9 border-transparent bg-red-100 text-danger hover:bg-red-200"
                              onClick={() => {
                                if (r.occupied_seats > 0) {
                                  setError("Cannot delete a room that has residents in it.");
                                } else {
                                  setDeletingRoom(r);
                                }
                              }}
                            />
                          </span>
                        </div>

                        <div
                          className="mt-3 flex flex-wrap items-center gap-1.5"
                          aria-label={`${r.vacant_seats} vacant of ${r.total_seats} seats`}
                        >
                          {(r.seat_statuses.length ? r.seat_statuses : Array.from({ length: r.total_seats }, () => "vacant")).map((st, i) => (
                            <span
                              key={i}
                              title={
                                st === "occupied" ? `Seat ${i + 1} · Occupied`
                                : st === "blocked" ? `Seat ${i + 1} · Blocked`
                                : `Seat ${i + 1} · Vacant`
                              }
                              className={`flex h-9 w-8 flex-col items-center justify-center rounded-md ${
                                st === "occupied"
                                  ? "bg-brand text-white"
                                  : st === "blocked"
                                    ? "bg-slate-200 text-muted"
                                    : "bg-green-100 text-success"
                              }`}
                            >
                              <BedSingle className="h-3.5 w-3.5" aria-hidden />
                              <span className="text-[9px] font-semibold leading-none">{i + 1}</span>
                            </span>
                          ))}
                          <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-success">
                            <Users className="h-3.5 w-3.5" aria-hidden />
                            {r.occupied_seats}/{r.total_seats}
                          </span>
                          {r.blocked_seats > 0 ? (
                            <span className="text-sm font-medium text-muted">
                              · {r.blocked_seats} blocked
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-3">
                          <div className="flex items-center justify-between text-xs text-muted">
                            <span>Occupancy</span>
                            <span className="font-semibold text-ink">
                              {r.total_seats ? Math.round((r.occupied_seats / r.total_seats) * 100) : 0}%
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={r.total_seats ? Math.round((r.occupied_seats / r.total_seats) * 100) : 0} aria-valuemin={0} aria-valuemax={100}>
                            <div
                              className="h-full rounded-full bg-brand"
                              style={{ width: `${r.total_seats ? (r.occupied_seats / r.total_seats) * 100 : 0}%` }}
                            />
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <StatusBadge status={occ.status} label={occ.label} />
                          <span className="text-xs text-muted">
                            {r.total_seats} seats
                          </span>
                          {(["ac", "cooler", "geyser"] as const).map((f) =>
                            r[`has_${f}`] ? (
                              <span
                                key={f}
                                className="rounded-full bg-active px-2 py-0.5 text-[11px] font-semibold text-brand"
                              >
                                {FACILITY_LABELS[f]}
                              </span>
                            ) : null
                          )}
                        </div>

                        <ul className="mt-3 grid gap-1 border-t border-line pt-3">
                          {r.residents.map((res) => (
                            <li key={res.id} className="flex flex-wrap items-center gap-2 text-sm">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openPerson(res.id);
                                }}
                                className="font-semibold text-brand hover:underline"
                              >
                                {res.full_name}
                              </button>
                              <span className="text-muted">{formatRs(res.monthly_total)}/mo</span>
                            </li>
                          ))}
                          {r.residents.length === 0 ? (
                            <li className="text-sm text-muted">Empty room.</li>
                          ) : null}
                        </ul>
                      </div>
                    </Card>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted">
                <span className="flex items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded bg-green-100 text-success">
                    <BedSingle className="h-3 w-3" aria-hidden />
                  </span>
                  Available seat
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded bg-brand text-white">
                    <BedSingle className="h-3 w-3" aria-hidden />
                  </span>
                  Occupied seat
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded bg-slate-200 text-muted">
                    <BedSingle className="h-3 w-3" aria-hidden />
                  </span>
                  Blocked seat
                </span>
              </div>

              {roomsPage ? (
                <div className="mt-4">
                  <Pagination
                    page={page}
                    pages={roomsPage.pages}
                    total={roomsPage.total}
                    onPage={(p) => loadRooms(p)}
                  />
                </div>
              ) : null}
            </>
          )}
          {person ? (
            <div className="mt-4">
              <PersonCard person={person} />
            </div>
          ) : null}
        </>
      )}

      {modal === "room" ? (
        <Modal title="Add room" onClose={closeModal}>
          <form onSubmit={createRoom} className="grid gap-4">
            {modalError ? <ErrorBox message={modalError} /> : null}
            <Input
              label="Room number"
              required
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="111"
              helperText="Required"
            />
            <Input
              label="Seats in this room"
              required
              type="number"
              min={1}
              max={12}
              value={seatCount}
              onChange={(e) => setSeatCount(e.target.value)}
              helperText="1–12 seats — beds are created automatically"
            />
            <Input
              label="Default monthly rent (Rs)"
              type="number"
              min={0}
              value={defaultRent}
              onChange={(e) => setDefaultRent(e.target.value)}
              helperText="Optional — prefilled as the rent when a resident is added to this room."
            />
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-ink">Facilities in this room</legend>
              <div className="grid gap-2">
                <span className="flex items-center justify-between text-sm text-ink">
                  Air conditioning (AC)
                  <Toggle label="Room has AC" checked={hasAc} onChange={setHasAc} />
                </span>
                <span className="flex items-center justify-between text-sm text-ink">
                  Cooler
                  <Toggle label="Room has cooler" checked={hasCooler} onChange={setHasCooler} />
                </span>
                <span className="flex items-center justify-between text-sm text-ink">
                  Geyser
                  <Toggle label="Room has geyser" checked={hasGeyser} onChange={setHasGeyser} />
                </span>
              </div>
              <p className="mt-2 text-xs text-muted">
                This only marks what is installed in the room — it does not add any charge to residents.
              </p>
            </fieldset>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Add room
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modal === "edit" && editing ? (
        <Modal title={`Edit Room ${editing.room_number}`} onClose={closeModal}>
          <form onSubmit={editRoom} className="grid gap-4">
            {modalError ? <ErrorBox message={modalError} /> : null}
            <Input
              label="Room number"
              required
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
            />
            <Input
              label="Seats in this room"
              required
              type="number"
              min={1}
              max={12}
              value={seatCount}
              onChange={(e) => setSeatCount(e.target.value)}
            />
            <Input
              label="Default monthly rent (Rs)"
              type="number"
              min={0}
              value={defaultRent}
              onChange={(e) => setDefaultRent(e.target.value)}
              helperText="Optional — prefilled as the rent when a resident is added to this room."
            />
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-ink">Facilities in this room</legend>
              <div className="grid gap-2">
                <span className="flex items-center justify-between text-sm text-ink">
                  Air conditioning (AC)
                  <Toggle label="Room has AC" checked={hasAc} onChange={setHasAc} />
                </span>
                <span className="flex items-center justify-between text-sm text-ink">
                  Cooler
                  <Toggle label="Room has cooler" checked={hasCooler} onChange={setHasCooler} />
                </span>
                <span className="flex items-center justify-between text-sm text-ink">
                  Geyser
                  <Toggle label="Room has geyser" checked={hasGeyser} onChange={setHasGeyser} />
                </span>
              </div>
            </fieldset>
            <p className="text-xs text-muted">
              Shrinking a room only removes vacant seats — a room with a resident in a seat that would go cannot be
              shrunk.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save changes
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modal === "view" && viewing ? (
        <Modal title={`Room ${viewing.room_number} — ${viewing.room_type}`} onClose={closeModal} size="lg">
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
              <span>
                Seats: <span className="font-semibold text-ink">{viewing.total_seats}</span> · Occupied{" "}
                <span className="font-semibold text-ink">{viewing.occupied_seats}</span> · Vacant{" "}
                <span className="font-semibold text-ink">{viewing.vacant_seats}</span>
                {viewing.blocked_seats > 0 ? (
                  <>
                    {" "}· Blocked <span className="font-semibold text-ink">{viewing.blocked_seats}</span>
                  </>
                ) : null}
              </span>
              {viewing.default_rent ? (
                <span>
                  Default rent: <span className="font-semibold text-ink">{formatRs(viewing.default_rent)}/mo</span>
                </span>
              ) : null}
              <span>
                Facilities:{" "}
                <span className="font-semibold text-ink">
                  {(["ac", "cooler", "geyser"] as const)
                    .filter((f) => viewing[`has_${f}`])
                    .map((f) => FACILITY_LABELS[f])
                    .join(" · ") || "None"}
                </span>
              </span>
            </div>
            <div>
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Occupancy</span>
                <span className="font-semibold text-ink">
                  {viewing.total_seats ? Math.round((viewing.occupied_seats / viewing.total_seats) * 100) : 0}%
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-brand"
                  style={{ width: `${viewing.total_seats ? (viewing.occupied_seats / viewing.total_seats) * 100 : 0}%` }}
                />
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold text-ink">Seats</p>
              <div className="flex flex-wrap gap-2">
                {viewing.seats.map((s) => {
                  const occupant = viewing.residents.find((r) => r.seat_id === s.id);
                  return (
                    <span
                      key={s.id}
                      className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
                        s.status === "occupied"
                          ? "border-brand/30 bg-active text-brand"
                          : s.status === "blocked"
                            ? "border-line bg-slate-100 text-muted"
                            : "border-line bg-page text-ink"
                      }`}
                    >
                      {s.seat_label} · {s.status}
                      {occupant ? ` · ${occupant.full_name}` : ""}
                      {s.status === "vacant" ? (
                        <button
                          type="button"
                          disabled={seatBusy === s.id}
                          onClick={() => toggleSeatBlock(s, true)}
                          className="flex items-center gap-1 rounded px-1 py-0.5 text-brand hover:bg-active disabled:opacity-50"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden /> Block
                        </button>
                      ) : null}
                      {s.status === "blocked" ? (
                        <button
                          type="button"
                          disabled={seatBusy === s.id}
                          onClick={() => toggleSeatBlock(s, false)}
                          className="flex items-center gap-1 rounded px-1 py-0.5 text-brand hover:bg-active disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden /> Unblock
                        </button>
                      ) : null}
                    </span>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted">Blocked seats are held for maintenance and cannot be assigned.</p>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold text-ink">Residents</p>
              <ul className="grid gap-2">
                {viewing.residents.map((res) => (
                  <li key={res.id} className="rounded-card border border-line bg-page p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openPerson(res.id)}
                        className="font-semibold text-brand hover:underline"
                      >
                        {res.full_name} · {res.phone}
                      </button>
                      <Button variant="secondary" className="h-9 px-3 text-xs" icon={ArrowRightLeft} onClick={() => openTransfer(res)}>
                        Transfer
                      </Button>
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      Base {formatRs(res.monthly_rent)} · Extras {formatRs(res.extras_total)} · Total{" "}
                      {formatRs(res.monthly_total)}/mo
                    </p>
                    {res.extras && res.extras.length > 0 ? (
                      <p className="text-xs text-muted">
                        {res.extras.map((e) => `${e.name} ${formatRs(e.monthly_amount)}${e.is_active ? "" : " (off)"}`).join(", ")}
                      </p>
                    ) : null}
                  </li>
                ))}
                {viewing.residents.length === 0 ? (
                  <li className="text-sm text-muted">No residents in this room yet.</li>
                ) : null}
              </ul>
            </div>
          </div>
        </Modal>
      ) : null}
      {modal === "transfer" && transferResident ? (
        <Modal title={`Transfer ${transferResident.full_name}`} onClose={closeModal}>
          <form onSubmit={submitTransfer} className="grid gap-4">
            {modalError ? <ErrorBox message={modalError} /> : null}
            <p className="text-sm text-muted">
              Move to another vacant seat. Rent history stays with the resident — only the seat changes.
            </p>
            <Select
              label="Room"
              required
              value={transferRoomId}
              onChange={(e) => onTransferRoomChange(e.target.value)}
              options={[
                { value: "", label: "Pick a room" },
                ...transferRooms.map((r) => ({
                  value: String(r.id),
                  label: `Room ${r.room_number} (${r.vacant_seats} vacant)`,
                })),
              ]}
            />
            <Select
              label="Vacant seat"
              required
              value={transferSeatId}
              disabled={!transferRoomId}
              onChange={(e) => setTransferSeatId(e.target.value)}
              options={[
                {
                  value: "",
                  label: transferRoomId
                    ? transferSeats.length
                      ? "Pick a vacant seat"
                      : "No vacant seats in this room"
                    : "Pick a room first",
                },
                ...transferSeats.map((s) => ({ value: String(s.id), label: s.seat_label })),
              ]}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" loading={transferBusy}>
                Transfer
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}

      <ConfirmDialog
        open={deletingRoom !== null}
        title={deletingRoom ? `Delete Room ${deletingRoom.room_number}?` : "Delete room?"}
        message="This room and its empty seats will be removed. This cannot be undone."
        confirmLabel="Delete room"
        onConfirm={deleteRoomConfirmed}
        onCancel={() => setDeletingRoom(null)}
        loading={saving}
      />
    </AdminShell>
  );
}

/* useSearchParams needs a Suspense boundary (Next.js App Router). */
export default function AdminRoomsPage() {
  return (
    <Suspense fallback={<Loading label="Loading…" />}>
      <AdminRoomsPageContent />
    </Suspense>
  );
}
