/* Admin rooms: compact room cards -> room view modal.
   No building controls anywhere on this page — rooms are listed for
   the whole hostel (GET /api/v1/admin/rooms) and a new room is created
   without picking a building: the backend uses the only building, or
   auto-creates a "Main Building" when there is none. Room create /
   edit / delete and room view are all proper modal pop-outs (no inline
   forms on the page). Room create: room number + seat count (1-12,
   seats auto-created) + optional default rent. No floor field
   anywhere. Search, availability, facilities, and sort are client-side
   over the loaded page: the backend room list endpoints take no
   search/availability parameter. Summary cards come from the live
   dashboard API. Seat block/unblock and resident transfers use the
   real backend endpoints; blocked seats are grey on the cards. */

"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BedDouble, BedSingle, DoorOpen, Plus, Users } from "lucide-react";
import { api, ApiError, unwrapPage, type Page } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { AdminShell } from "@/components/AdminShell";
import { type PersonCardData } from "@/components/PersonCard";
import { type ExtraCharge } from "@/components/ExtraCharges";
import { ResidentDetailsModal } from "@/components/admin/residents/ResidentDetailsModal";
import { RoomCardItem } from "@/components/admin/rooms/RoomCardItem";
import { RoomsToolbar } from "@/components/admin/rooms/RoomsToolbar";
import { RoomViewModal } from "@/components/admin/rooms/RoomViewModal";
import { SeatStatusLegend } from "@/components/admin/rooms/SeatStatusLegend";
import type {
  AvailabilityFilter,
  FacilityFilter,
  RoomCard,
  RoomDetail,
  RoomResident,
  RoomSort,
  Seat,
} from "@/components/admin/rooms/types";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBox,
  Input,
  Loading,
  MetricCard,
  Modal,
  Pagination,
  Select,
  Toggle,
  useToast,
} from "@/components/ui";
import { MetricGrid } from "@/components/responsive/MetricGrid";
import { PageHeader } from "@/components/responsive/PageHeader";

interface DashboardSummary {
  total_residents: number;
  total_seats: number;
  vacant_seats: number;
  occupied_seats: number;
  total_rooms: number;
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
    validAvailability(searchParams.get("availability")),
  );

  function applyAvailability(v: AvailabilityFilter) {
    setAvailability(v);
    router.replace(v === "all" ? pathname : `${pathname}?availability=${v}`);
  }

  const [person, setPerson] = useState<PersonCardData | null>(null);
  const [personExtras, setPersonExtras] = useState<ExtraCharge[]>([]);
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
  const [sort, setSort] = useState<RoomSort>("number");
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
        const data = await api<Page<RoomCard>>(`/api/v1/admin/rooms?page=${p}&page_size=9`, { auth: true });
        setRooms(data.items);
        setRoomsPage(data);
        setPage(p);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t.tryAgain);
      }
    },
    [t],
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
    const q = search.trim().toLowerCase().replace(/\s+/g, "");
    let list = rooms;
    if (q) {
      list = list.filter((r) => `room${r.room_number}`.toLowerCase().replace(/\s+/g, "").includes(q));
    }
    if (facilityFilter === "ac") list = list.filter((r) => r.has_ac);
    if (facilityFilter === "cooler") list = list.filter((r) => r.has_cooler);
    if (facilityFilter === "geyser") list = list.filter((r) => r.has_geyser);
    if (availability === "vacant") list = list.filter((r) => r.vacant_seats > 0);
    if (availability === "full") list = list.filter((r) => r.vacant_seats === 0);

    const sorted = [...list];
    if (sort === "occupancy") {
      sorted.sort((a, b) => {
        const ap = a.total_seats ? a.occupied_seats / a.total_seats : 0;
        const bp = b.total_seats ? b.occupied_seats / b.total_seats : 0;
        return bp - ap || a.room_number.localeCompare(b.room_number, undefined, { numeric: true });
      });
    } else if (sort === "vacant") {
      sorted.sort(
        (a, b) => b.vacant_seats - a.vacant_seats || a.room_number.localeCompare(b.room_number, undefined, { numeric: true }),
      );
    } else {
      sorted.sort((a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true }));
    }
    return sorted;
  }, [rooms, availability, facilityFilter, search, sort]);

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
      const card = await api<PersonCardData>(`/api/v1/admin/residents/${id}`, { auth: true });
      setPerson(card);
      setPersonExtras(card.extras ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    }
  }

  async function refreshPerson() {
    if (person) await openPerson(person.id);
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

  function requestDelete(room: RoomCard) {
    if (room.occupied_seats > 0) {
      setError("Cannot delete a room that has residents in it.");
      return;
    }
    setDeletingRoom(room);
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
      setPersonExtras(updated.extras ?? []);
      if (viewing) await refreshViewing(viewing.id);
      loadRooms(page);
      loadSummary();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setTransferBusy(false);
    }
  }

  return (
    <AdminShell>
      <PageHeader
        title={t.rooms}
        sub="Manage rooms, seats, and residents at a glance."
        actions={
          <Button icon={Plus} onClick={startCreateRoom} className="h-11">
            Add room
          </Button>
        }
      />

      {error ? (
        <div className="mb-4">
          <ErrorBox message={error} />
        </div>
      ) : null}

      {loading ? (
        <Loading label={t.loading} />
      ) : (
        <>
          {summary ? (
            <MetricGrid>
              <MetricCard compact icon={DoorOpen} label="Total rooms" value={summary.total_rooms} />
              <MetricCard compact icon={BedSingle} label="Total seats" value={summary.total_seats} />
              <MetricCard compact icon={Users} label="Occupied seats" value={summary.occupied_seats} />
              <MetricCard compact icon={BedDouble} label="Vacant seats" value={summary.vacant_seats} tone="success" />
            </MetricGrid>
          ) : null}

          <RoomsToolbar
            search={search}
            onSearch={setSearch}
            availability={availability}
            onAvailability={applyAvailability}
            facilityFilter={facilityFilter}
            onFacility={setFacilityFilter}
            sort={sort}
            onSort={setSort}
          />

          {rooms.length === 0 ? (
            <EmptyState
              icon={DoorOpen}
              title="No rooms yet"
              description="Add the first room to start assigning seats."
              action={
                <Button icon={Plus} onClick={startCreateRoom}>
                  Add room
                </Button>
              }
            />
          ) : filteredRooms.length === 0 ? (
            <EmptyState
              icon={DoorOpen}
              title="No rooms match this filter"
              description="Try a different search, availability, or facility filter."
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch("");
                    applyAvailability("all");
                    setFacilityFilter("all");
                    setSort("number");
                  }}
                >
                  Show all rooms
                </Button>
              }
            />
          ) : (
            <>
              <SeatStatusLegend className="mb-3" />

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {filteredRooms.map((r) => (
                  <RoomCardItem
                    key={r.id}
                    room={r}
                    onView={openView}
                    onEdit={startEdit}
                    onDelete={requestDelete}
                    onOpenResident={openPerson}
                  />
                ))}
              </div>

              {roomsPage ? (
                <div className="mt-4">
                  <Pagination page={page} pages={roomsPage.pages} total={roomsPage.total} onPage={(p) => loadRooms(p)} />
                </div>
              ) : null}
            </>
          )}
        </>
      )}

      {modal === "room" ? (
        <Modal
          title="Add room"
          variant="sheet"
          onClose={closeModal}
          footer={
            <>
              <Button variant="secondary" type="button" className="min-h-11" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" form="add-room-form" className="min-h-11" loading={saving}>
                Add room
              </Button>
            </>
          }
        >
          <form id="add-room-form" onSubmit={createRoom} className="grid gap-4">
            {modalError ? <ErrorBox message={modalError} /> : null}
            <Input
              label="Room number"
              required
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="e.g. 101"
            />
            <Select
              label="Seat count"
              required
              value={seatCount}
              onChange={(e) => setSeatCount(e.target.value)}
              options={Array.from({ length: 12 }, (_, i) => ({
                value: String(i + 1),
                label: `${i + 1}-seater`,
              }))}
            />
            <Input
              label="Default rent (optional)"
              type="number"
              min={0}
              value={defaultRent}
              onChange={(e) => setDefaultRent(e.target.value)}
              placeholder="Rs / month"
            />
            <fieldset className="grid gap-2">
              <legend className="text-sm font-semibold text-ink">Facilities</legend>
              <div className="grid gap-2 rounded-lg border border-line p-3">
                <span className="flex items-center justify-between text-sm text-ink">
                  AC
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
          </form>
        </Modal>
      ) : null}

      {modal === "edit" && editing ? (
        <Modal
          title={`Edit Room ${editing.room_number}`}
          variant="sheet"
          onClose={closeModal}
          footer={
            <>
              <Button variant="secondary" type="button" className="min-h-11" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" form="edit-room-form" className="min-h-11" loading={saving}>
                Save changes
              </Button>
            </>
          }
        >
          <form id="edit-room-form" onSubmit={editRoom} className="grid gap-4">
            {modalError ? <ErrorBox message={modalError} /> : null}
            <Input
              label="Room number"
              required
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
            />
            <Select
              label="Seat count"
              required
              value={seatCount}
              onChange={(e) => setSeatCount(e.target.value)}
              options={Array.from({ length: 12 }, (_, i) => ({
                value: String(i + 1),
                label: `${i + 1}-seater`,
              }))}
            />
            <Input
              label="Default rent (optional)"
              type="number"
              min={0}
              value={defaultRent}
              onChange={(e) => setDefaultRent(e.target.value)}
              placeholder="Rs / month"
            />
            <fieldset className="grid gap-2">
              <legend className="text-sm font-semibold text-ink">Facilities</legend>
              <div className="grid gap-2 rounded-lg border border-line p-3">
                <span className="flex items-center justify-between text-sm text-ink">
                  AC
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
          </form>
        </Modal>
      ) : null}

      {modal === "view" && viewing && !person ? (
        <RoomViewModal
          viewing={viewing}
          seatBusy={seatBusy}
          onClose={closeModal}
          onToggleBlock={toggleSeatBlock}
          onOpenResident={openPerson}
          onTransfer={openTransfer}
        />
      ) : null}

      {modal === "transfer" && transferResident ? (
        <Modal
          title={`Transfer ${transferResident.full_name}`}
          variant="sheet"
          onClose={closeModal}
          footer={
            <>
              <Button variant="secondary" type="button" className="min-h-11" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" form="transfer-form" className="min-h-11" loading={transferBusy}>
                Transfer
              </Button>
            </>
          }
        >
          <form id="transfer-form" onSubmit={submitTransfer} className="grid gap-4">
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
          </form>
        </Modal>
      ) : null}

      {person ? (
        <ResidentDetailsModal
          person={{ ...person, extras: personExtras }}
          extras={personExtras}
          onClose={() => {
            setPerson(null);
            setPersonExtras([]);
          }}
          onExtrasChanged={() => void refreshPerson()}
        />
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

export default function AdminRoomsPage() {
  return (
    <Suspense fallback={<Loading label="Loading…" />}>
      <AdminRoomsPageContent />
    </Suspense>
  );
}
