import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, apiBlob, apiForm, deleteContact as deleteContactRequest, getDefaultSequence, updateContact as updateContactRequest } from "../api/client";
import type { Contact, ContactCreate, ContactUpdate, Deal, FollowUpSequence } from "../api/types";
import { budgetWindow, formatInr } from "../utils/budget";
import Modal from "../components/Modal";

type CsvFailedRow = {
  row_number: number;
  column_name: string;
  error_reason: string;
  row: Record<string, string>;
};

type CsvImportResponse = {
  created: number;
  success_count: number;
  failed_count: number;
  failed_rows: CsvFailedRow[];
};

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [sequence, setSequence] = useState<FollowUpSequence | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [loading, setLoading] = useState(true);
  const [importSummary, setImportSummary] = useState<CsvImportResponse | null>(null);

  function downloadFailedRowsCsv(rows: CsvFailedRow[]) {
    const headers = ["row_number", "column_name", "error_reason"];
    const dynamicHeaders = Array.from(new Set(rows.flatMap((item) => Object.keys(item.row || {}))));
    const csv = [
      [...headers, ...dynamicHeaders].join(","),
      ...rows.map((item) =>
        [
          item.row_number,
          item.column_name,
          JSON.stringify(item.error_reason),
          ...dynamicHeaders.map((key) => JSON.stringify(item.row?.[key] ?? "")),
        ].join(","),
      ),
    ].join("\n");
    downloadBlob("failed_rows.csv", new Blob([csv], { type: "text/csv;charset=utf-8" }));
  }

  async function load() {
    setError(null);
    setLoading(true);
    try {
      const [contactRows, sequenceRow, dealRows] = await Promise.all([
        api<Contact[]>("/contacts"),
        getDefaultSequence(),
        api<Deal[]>("/deals").catch(() => [] as Deal[]),
      ]);
      setContacts(contactRows);
      setSequence(sequenceRow);
      setDeals(dealRows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load contacts");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  // dealId -> clients it is already shortlisted for (one property can go to many clients)
  const dealClients = useMemo(() => {
    const map = new Map<string, { id: string; name: string }[]>();
    for (const c of contacts) {
      for (const p of c.properties ?? []) {
        const list = map.get(p.id) ?? [];
        list.push({ id: c.id, name: c.name });
        map.set(p.id, list);
      }
    }
    return map;
  }, [contacts]);

  async function saveProperties(contactId: string, dealIds: string[]) {
    return api<Contact>(`/contacts/${contactId}/properties`, { method: "PUT", body: JSON.stringify({ deal_ids: dealIds }) });
  }

  return (
    <div className="page">
      <div className="pageHeader">
        <div>
          <div className="h1">Contacts</div>
          <div className="muted">Client and partner directory.</div>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setCreateOpen(true)} type="button">
            + New Contact
          </button>
          <button
            className="btn ghost"
            type="button"
            onClick={async () => {
              try {
                const blob = await apiBlob("/csv/export/contacts");
                downloadBlob("contacts.csv", blob);
              } catch (e) {
                setError(e instanceof Error ? e.message : "Export failed");
              }
            }}
          >
            Export CSV
          </button>
          <label className="btn ghost" style={{ cursor: "pointer" }}>
            Import CSV/XLSX
            <input
              type="file"
              accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              style={{ display: "none" }}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const fd = new FormData();
                  fd.append("file", file);
                  const result = await apiForm<CsvImportResponse>("/csv/import/contacts", fd);
                  setImportSummary(result);
                  await load();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Import failed");
                } finally {
                  e.target.value = "";
                }
              }}
            />
          </label>
          <button className="btn ghost" onClick={() => void load()} type="button">
            Refresh
          </button>
        </div>
      </div>
      {error ? <div className="alert">{error}</div> : null}
      <section className="card card-pad" style={{ marginBottom: 20 }}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div className="cardTitle">Default saved sequence</div>
            <div className="muted">This is the follow-up sequence your team can use while working these contacts.</div>
          </div>
          <a className="btn ghost compact" href="/sequences">
            Open sequence
          </a>
        </div>
        {sequence ? (
          <div className="sequenceSteps" style={{ marginTop: 16 }}>
            {sequence.steps.map((step, index) => (
              <div key={step.id} className="sequenceStepCard">
                <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                  <div className="sequenceStepBadge">Step {index + 1}</div>
                  <span className="tag">{step.delay}</span>
                </div>
                <div className="tdTitle" style={{ marginTop: 10 }}>{step.subject}</div>
                <div className="muted" style={{ marginTop: 6 }}>{step.body}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="muted" style={{ marginTop: 16 }}>No saved sequence yet.</div>
        )}
      </section>
      {importSummary ? (
        <div className={importSummary.failed_count > 0 ? "alert" : "alert ok"}>
          Imported {importSummary.success_count} records. {importSummary.failed_count} rows failed
          {importSummary.failed_count > 0 ? " — see details below." : "."}
          {importSummary.failed_count > 0 ? (
            <div style={{ marginTop: 12 }}>
              <button className="btn ghost" type="button" onClick={() => downloadFailedRowsCsv(importSummary.failed_rows)}>
                Download failed_rows.csv
              </button>
              <div className="list" style={{ marginTop: 10 }}>
                {importSummary.failed_rows.map((row) => (
                  <div key={`${row.row_number}-${row.column_name}`} className="listItem">
                    Row {row.row_number} · {row.column_name} · {row.error_reason}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="tableWrap">
        <table className="table">
          <thead>
            <tr>
              <th className="colName">Name</th>
              <th>Occupation</th>
              <th className="colRole">Purpose</th>
              <th className="colBudget">Client budget</th>
              <th className="colProperty">Property</th>
              <th className="colPhone">Phone</th>
              <th className="colEmail">Email</th>
              <th className="colTags">Feedback</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {contacts.map((c) => (
              <tr key={c.id}>
                <td className="colName">
                  <button className="linkBtn" type="button" onClick={() => setEditingContact(c)} title="Edit client details">
                    {c.name}
                  </button>
                </td>
                <td>{c.occupation || "-"}</td>
                <td className="colRole">{c.role}</td>
                <td className="colBudget">{c.budget || "-"}</td>
                <td className="colProperty">
                  {c.properties?.length ? (
                    <div className="contactProps">
                      {c.properties.map((p) => (
                        <Link
                          key={p.id}
                          to={`/deals/${p.id}`}
                          className={p.inventory_status === "sold" ? "tag soldTag" : "tag"}
                          title={p.inventory_status === "sold" ? "Sold" : p.stage ? `Stage: ${p.stage}` : undefined}
                        >
                          {p.title}
                          {p.inventory_status === "sold" ? " · Sold" : ""}
                        </Link>
                      ))}
                    </div>
                  ) : (
                    "-"
                  )}
                </td>
                <td className="colPhone">{c.phone ?? "-"}</td>
                <td className="colEmail">{c.email ?? "-"}</td>
                <td className="colTags">{c.tags || "-"}</td>
                <td>
                  <div className="row">
                    <button className="btn ghost compact" type="button" onClick={() => setEditingContact(c)}>
                      Edit
                    </button>
                    <button
                      className="btn ghost compact"
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Delete contact "${c.name}"?`)) return;
                        try {
                          await deleteContactRequest(c.id);
                          setContacts((prev) => prev.filter((row) => row.id !== c.id));
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "Delete failed");
                        }
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {loading ? (
              [1, 2, 3, 4, 5].map((i) => (
                <tr key={i}>
                  {[80, 55, 40, 45, 60, 50, 60, 45, 38].map((w, j) => (
                    <td key={j}><div className="skeletonBar" style={{ width: `${w}%` }} /></td>
                  ))}
                </tr>
              ))
            ) : contacts.length === 0 ? (
              <tr>
                <td colSpan={9} className="muted">
                  No contacts yet. Add your first one to start building deal relationships.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Modal title="Create Contact" open={createOpen} onClose={() => setCreateOpen(false)}>
        <CreateContactForm
          deals={deals}
          dealClients={dealClients}
          onCreate={async (payload, dealIds) => {
            let created = await api<Contact>("/contacts", { method: "POST", body: JSON.stringify(payload) });
            if (dealIds.length) created = await saveProperties(created.id, dealIds);
            setContacts((prev) => [created, ...prev]);
            setCreateOpen(false);
            if (dealIds.length) void load();
          }}
        />
      </Modal>

      <Modal title="Edit Contact" open={Boolean(editingContact)} onClose={() => setEditingContact(null)}>
        {editingContact ? (
          <CreateContactForm
            key={editingContact.id}
            initialValue={editingContact}
            submitLabel="Save changes"
            deals={deals}
            dealClients={dealClients}
            contactId={editingContact.id}
            onCreate={async (payload, dealIds) => {
              let updated = await updateContactRequest(editingContact.id, payload as ContactUpdate);
              const before = (editingContact.properties ?? []).map((p) => p.id).sort().join(",");
              const propsChanged = before !== [...dealIds].sort().join(",");
              if (propsChanged) updated = await saveProperties(editingContact.id, dealIds);
              setContacts((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
              setEditingContact(null);
              if (propsChanged) void load();
            }}
          />
        ) : null}
      </Modal>
    </div>
  );
}

function CreateContactForm({
  onCreate,
  initialValue,
  submitLabel = "Create contact",
  deals,
  dealClients,
  contactId,
}: {
  onCreate: (payload: ContactCreate, dealIds: string[]) => Promise<void>;
  initialValue?: Partial<Contact> | null;
  submitLabel?: string;
  deals: Deal[];
  dealClients: Map<string, { id: string; name: string }[]>;
  contactId?: string;
}) {
  const [name, setName] = useState(initialValue?.name ?? "");
  const [occupation, setOccupation] = useState(initialValue?.occupation ?? "");
  const [role, setRole] = useState(initialValue?.role ?? "buyer");
  const [budget, setBudget] = useState(initialValue?.budget ?? "");
  const [phone, setPhone] = useState(initialValue?.phone ?? "");
  const [email, setEmail] = useState(initialValue?.email ?? "");
  const [tags, setTags] = useState(initialValue?.tags ?? "");
  const [notes, setNotes] = useState(initialValue?.notes ?? "");
  const [dealIds, setDealIds] = useState<string[]>((initialValue?.properties ?? []).map((p) => p.id));
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canSubmit = name.trim().length >= 2 && !busy;

  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!canSubmit) return;
        setBusy(true);
        setFormError(null);
        try {
          await onCreate({
            name: name.trim(),
            occupation: occupation.trim(),
            role,
            budget: budget.trim(),
            phone: phone.trim() || null,
            email: email.trim() || null,
            tags: tags.trim(),
            notes: notes.trim()
          }, dealIds);
        } catch (err) {
          setFormError(err instanceof Error ? err.message : "Could not save contact");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Client, owner, investor, or partner" />
      </label>
      <div className="grid2">
        <label>
          Occupation
          <input value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="Doctor, founder, investor, salaried" />
        </label>
        <label>
          Purpose
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="buyer">Buyer</option>
            <option value="seller">Seller</option>
            <option value="investor">Investor</option>
            <option value="tenant">Tenant</option>
            <option value="other">Other</option>
          </select>
        </label>
      </div>
      <label>
        Client budget
        <input value={budget} maxLength={120} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 80L - 1.2 Cr" />
      </label>
      <div className="formField">
        <span>Properties</span>
        <PropertyPicker
          deals={deals}
          budget={budget}
          selected={dealIds}
          onChange={setDealIds}
          dealClients={dealClients}
          contactId={contactId}
        />
      </div>
      <label>
        Phone
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98XXXXXXXX" />
      </label>
      <label>
        Email
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
      </label>
      <label>
        Feedback
        <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Hot, needs callback, liked inventory, budget mismatch" />
      </label>
      <label>
        Notes
        <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Preferences, urgency, and follow-up context" />
      </label>
      {formError ? <div className="alert">{formError}</div> : null}
      <div className="row right">
        <button className="btn" disabled={!canSubmit} type="submit">
          {busy ? "Saving..." : submitLabel}
        </button>
      </div>
    </form>
  );
}

function PropertyPicker({
  deals,
  budget,
  selected,
  onChange,
  dealClients,
  contactId,
}: {
  deals: Deal[];
  budget: string;
  selected: string[];
  onChange: (ids: string[]) => void;
  dealClients: Map<string, { id: string; name: string }[]>;
  contactId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const budgetRange = useMemo(() => budgetWindow(budget, 0.2), [budget]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const byId = useMemo(() => new Map(deals.map((d) => [d.id, d])), [deals]);

  const inBudget = (deal: Deal) =>
    budgetRange != null && deal.ticket_size != null && deal.ticket_size >= budgetRange[0] && deal.ticket_size <= budgetRange[1];

  const options = useMemo(() => {
    const term = query.trim().toLowerCase();
    return deals
      .filter((deal) => {
        if (isSold(deal) && !selectedSet.has(deal.id)) return false;
        if (term && !`${deal.title} ${deal.city} ${deal.area}`.toLowerCase().includes(term)) return false;
        if (showAll || budgetRange == null) return true;
        return inBudget(deal) || selectedSet.has(deal.id);
      })
      .sort((a, b) => Number(inBudget(b)) - Number(inBudget(a)) || (a.ticket_size ?? Infinity) - (b.ticket_size ?? Infinity));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deals, query, showAll, budgetRange, selectedSet]);

  const isSold = (deal: Deal) => deal.inventory_status === "sold" || deal.status === "closed";
  const toggle = (id: string) => onChange(selectedSet.has(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const inBudgetCount = budgetRange ? deals.filter((d) => inBudget(d) && !isSold(d)).length : 0;

  return (
    <div className="propPicker">
      {selected.length ? (
        <div className="propChips">
          {selected.map((id) => (
            <span key={id} className="tag propChip">
              {byId.get(id)?.title ?? "Property"}
              <button type="button" aria-label="Remove property" onClick={() => toggle(id)}>×</button>
            </span>
          ))}
        </div>
      ) : null}
      <button type="button" className="propPickerToggle" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span>{selected.length ? `${selected.length} selected` : "Select properties"}</span>
        <span aria-hidden>{open ? "▴" : "▾"}</span>
      </button>
      {open ? (
        <div className="propPickerPanel">
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search property by name, city or area"
            aria-label="Search properties"
          />
          <div className="propPickerMeta">
            <span className="muted small">
              {budgetRange
                ? `${inBudgetCount} within budget ±20% (${formatInr(budgetRange[0])} – ${formatInr(budgetRange[1])})`
                : budget.trim()
                  ? "Budget not recognised — showing all properties"
                  : "Add a client budget to see matching properties"}
            </span>
            {budgetRange ? (
              <label className="propPickerAll">
                <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show all
              </label>
            ) : null}
          </div>
          <div className="propPickerList" role="listbox" aria-multiselectable="true">
            {options.length ? (
              options.map((deal) => {
                const others = (dealClients.get(deal.id) ?? []).filter((c) => c.id !== contactId);
                const sharedWith = others.length
                  ? ` · also shortlisted for ${others.slice(0, 2).map((c) => c.name).join(", ")}${others.length > 2 ? ` +${others.length - 2}` : ""}`
                  : "";
                return (
                  <label key={deal.id} className="propOption">
                    <input type="checkbox" checked={selectedSet.has(deal.id)} onChange={() => toggle(deal.id)} />
                    <span className="propOptionMain">
                      <b>{deal.title}</b>
                      <span className="muted small">
                        {[deal.area, deal.city].filter(Boolean).join(", ") || "No location"} · {formatInr(deal.ticket_size)}
                        {sharedWith}
                      </span>
                    </span>
                    {isSold(deal) ? <span className="propBadge sold">Sold</span> : inBudget(deal) ? <span className="propBadge">In budget</span> : null}
                  </label>
                );
              })
            ) : (
              <div className="muted small propEmpty">No properties match. Try "Show all" or another search.</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
