/* Admin residents: searchable, filterable table, details modal,
   3-step add wizard, export CSV. List API only supports ?search=;
   building/room/status filters are client-side on the loaded page.
   Seat names resolved from buildings/rooms/seats endpoints. */

"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  api,
  ApiError,
  downloadFile,
  unwrapPage,
  type Page,
} from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { AdminShell } from "@/components/AdminShell";
import type { PersonCardData } from "@/components/PersonCard";
import type { ExtraCharge } from "@/components/ExtraCharges";
import { AddResidentWizard } from "@/components/admin/residents/AddResidentWizard";
import { EditResidentModal } from "@/components/admin/residents/EditResidentModal";
import { ResidentDetailsModal } from "@/components/admin/residents/ResidentDetailsModal";
import { ResidentsHeader } from "@/components/admin/residents/ResidentsHeader";
import { ResidentsTable } from "@/components/admin/residents/ResidentsTable";
import { ResidentsToolbar } from "@/components/admin/residents/ResidentsToolbar";
import type {
  Building,
  ResidentRow,
  Room,
  RoomEx,
  Seat,
  SeatLocation,
} from "@/components/admin/residents/types";
import { ConfirmDialog, ErrorBox, Loading, useToast } from "@/components/ui";

export default function AdminResidentsPage() {
  return (
    <Suspense fallback={<Loading label="Loading…" />}>
      <AdminResidentsPageContent />
    </Suspense>
  );
}

function AdminResidentsPageContent() {
  const { t } = useLang();
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get("search") ?? "";
  const toast = useToast();

  const [rows, setRows] = useState<ResidentRow[]>([]);
  const [pageData, setPageData] = useState<Page<ResidentRow> | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [buildingFilter, setBuildingFilter] = useState("");
  const [roomFilter, setRoomFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [person, setPerson] = useState<PersonCardData | null>(null);
  const [personExtras, setPersonExtras] = useState<ExtraCharge[]>([]);
  const [editing, setEditing] = useState<PersonCardData | null>(null);
  const [deleting, setDeleting] = useState<ResidentRow | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showWizard, setShowWizard] = useState(false);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [allRooms, setAllRooms] = useState<RoomEx[]>([]);
  const [seatsByRoom, setSeatsByRoom] = useState<Record<number, Seat[]>>({});
  const [seatMap, setSeatMap] = useState<Record<number, SeatLocation>>({});

  const load = useCallback(
    async (p = 1, q = "") => {
      try {
        const qs = new URLSearchParams({ page: String(p), page_size: "20" });
        if (q.trim()) qs.set("search", q.trim());
        const data = await api<Page<ResidentRow>>(`/api/v1/admin/residents?${qs.toString()}`, { auth: true });
        setRows(data.items);
        setPageData(data);
        setPage(p);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t.tryAgain);
      } finally {
        setLoading(false);
      }
    },
    [t],
  );

  const buildLookup = useCallback(async () => {
    try {
      const b = await api<Page<Building>>("/api/v1/admin/buildings?page=1&page_size=100", { auth: true });
      const list = unwrapPage(b);
      setBuildings(list);
      const roomLists = await Promise.all(
        list.map((bd) =>
          api<Page<Room>>(`/api/v1/admin/buildings/${bd.id}/rooms?page=1&page_size=100`, { auth: true })
            .then((d) => unwrapPage(d).map((r) => ({ ...r, buildingId: bd.id, buildingName: bd.name })))
            .catch(() => [] as RoomEx[]),
        ),
      );
      const rooms = roomLists.flat();
      setAllRooms(rooms);
      const seatLists = await Promise.all(
        rooms.map((r) =>
          api<Seat[]>(`/api/v1/admin/rooms/${r.id}/seats`, { auth: true })
            .then((s) => ({ room: r, seats: s }))
            .catch(() => ({ room: r, seats: [] as Seat[] })),
        ),
      );
      const byRoom: Record<number, Seat[]> = {};
      const map: Record<number, SeatLocation> = {};
      for (const { room, seats } of seatLists) {
        byRoom[room.id] = seats;
        for (const s of seats) {
          map[s.id] = {
            building: room.buildingName,
            room: room.room_number,
            seat: s.seat_label,
            buildingId: room.buildingId,
            roomId: room.id,
          };
        }
      }
      setSeatsByRoom(byRoom);
      setSeatMap(map);
    } catch {
      // Lookup failed — table still renders; location cells show "—".
    }
  }, []);

  useEffect(() => {
    setSearch(urlSearch);
    setSearchInput(urlSearch);
    load(1, urlSearch);
  }, [load, urlSearch]);

  useEffect(() => {
    buildLookup();
  }, [buildLookup]);

  const roomsForFilter = useMemo(
    () => (buildingFilter ? allRooms.filter((r) => r.buildingId === Number(buildingFilter)) : allRooms),
    [allRooms, buildingFilter],
  );

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        const loc = r.seat_id != null ? seatMap[r.seat_id] : undefined;
        if (buildingFilter && loc?.buildingId !== Number(buildingFilter)) return false;
        if (roomFilter && loc?.roomId !== Number(roomFilter)) return false;
        if (statusFilter && r.status !== statusFilter) return false;
        return true;
      }),
    [rows, seatMap, buildingFilter, roomFilter, statusFilter],
  );

  /** Status counts from the current loaded page (before status pill filter). */
  const statusCounts = useMemo(() => {
    const base = rows.filter((r) => {
      const loc = r.seat_id != null ? seatMap[r.seat_id] : undefined;
      if (buildingFilter && loc?.buildingId !== Number(buildingFilter)) return false;
      if (roomFilter && loc?.roomId !== Number(roomFilter)) return false;
      return true;
    });
    const map = new Map<string, number>();
    for (const r of base) map.set(r.status, (map.get(r.status) ?? 0) + 1);
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([status, count]) => ({ status, count }));
  }, [rows, seatMap, buildingFilter, roomFilter]);

  const filtersActive = Boolean(search || buildingFilter || roomFilter || statusFilter);

  function clearFilters() {
    setSearch("");
    setSearchInput("");
    setBuildingFilter("");
    setRoomFilter("");
    setStatusFilter("");
    router.replace("/admin/residents");
    load(1, "");
  }

  function submitSearch() {
    const q = searchInput.trim();
    router.replace(q ? `/admin/residents?search=${encodeURIComponent(q)}` : "/admin/residents");
  }

  async function openPerson(id: number) {
    try {
      const card = await api<PersonCardData>(`/api/v1/admin/residents/${id}`, { auth: true });
      setPerson(card);
      setPersonExtras(card.extras ?? []);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t.tryAgain;
      setError(message);
      toast.error(message);
    }
  }

  async function refreshPerson() {
    if (person) openPerson(person.id);
  }

  async function openEdit(id: number) {
    try {
      const card = await api<PersonCardData>(`/api/v1/admin/residents/${id}`, { auth: true });
      setPerson(null);
      setEditing(card);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t.tryAgain;
      setError(message);
      toast.error(message);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await api(`/api/v1/admin/residents/${deleting.id}`, { method: "DELETE", auth: true });
      toast.success(`${deleting.full_name} checked out.`);
      setDeleting(null);
      if (person?.id === deleting.id) setPerson(null);
      if (editing?.id === deleting.id) setEditing(null);
      await load(page, search);
      await buildLookup();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setDeletingBusy(false);
    }
  }

  async function exportCsv() {
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
      await downloadFile(`/api/v1/admin/residents/export${qs}`, "taqwa-residents.csv");
      toast.success("Residents CSV downloaded.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t.tryAgain);
    }
  }

  return (
    <AdminShell>
      <ResidentsHeader title={t.residents} onExport={() => void exportCsv()} onAdd={() => setShowWizard(true)} />

      {error ? (
        <div className="mb-4">
          <ErrorBox message={error} />
        </div>
      ) : null}

      <ResidentsToolbar
        searchInput={searchInput}
        onSearchInput={setSearchInput}
        onSearchSubmit={submitSearch}
        buildings={buildings}
        roomsForFilter={roomsForFilter}
        buildingFilter={buildingFilter}
        roomFilter={roomFilter}
        statusFilter={statusFilter}
        statusCounts={statusCounts}
        onBuilding={(v) => {
          setBuildingFilter(v);
          setRoomFilter("");
        }}
        onRoom={setRoomFilter}
        onStatus={setStatusFilter}
        filtersActive={filtersActive}
        onClear={clearFilters}
      />

      <ResidentsTable
        loading={loading}
        rows={filtered}
        seatMap={seatMap}
        filtersActive={filtersActive}
        page={page}
        pages={pageData?.pages ?? 1}
        total={pageData?.total ?? rows.length}
        onPage={(p) => load(p, search)}
        onView={(id) => void openPerson(id)}
        onEdit={(id) => void openEdit(id)}
        onDelete={setDeleting}
        onClearFilters={clearFilters}
        onAdd={() => setShowWizard(true)}
      />

      {person ? (
        <ResidentDetailsModal
          person={{ ...person, extras: personExtras }}
          extras={personExtras}
          onClose={() => setPerson(null)}
          onExtrasChanged={() => void refreshPerson()}
        />
      ) : null}

      {editing ? (
        <EditResidentModal
          person={editing}
          buildings={buildings}
          allRooms={allRooms}
          seatsByRoom={seatsByRoom}
          seatMap={seatMap}
          onClose={() => setEditing(null)}
          onSaved={() => {
            load(page, search);
            buildLookup();
          }}
        />
      ) : null}

      {showWizard ? (
        <AddResidentWizard
          buildings={buildings}
          allRooms={allRooms}
          seatsByRoom={seatsByRoom}
          onClose={() => setShowWizard(false)}
          onAdded={() => {
            load(1, search);
            buildLookup();
          }}
        />
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Check out ${deleting.full_name}?` : "Check out resident?"}
        message="Their seat will be freed and login disabled. Rent and payment history are kept. This cannot be undone from here."
        confirmLabel="Check out"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
        loading={deletingBusy}
      />
    </AdminShell>
  );
}
