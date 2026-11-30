"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Minus, PackageOpen, Plus, Search, Wrench, X } from "lucide-react";
import { getSalesProducts, updateSalesProduct, type SalesProduct } from "@/services/vendas.service";
import ProductPicker from "../vendas/product-picker";

type Mode = "ADD" | "REMOVE" | "SET";
const modes: { value: Mode; label: string; icon: typeof Plus }[] = [{ value: "ADD", label: "Inclusão", icon: Plus }, { value: "REMOVE", label: "Retirada", icon: Minus }, { value: "SET", label: "Novo saldo", icon: Wrench }];
const quantity = (value: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(value);
const parse = (value: string) => Number(value.trim().replace(/\./g, "").replace(",", "."));
const escapeDialogText = (value: string) =>
  value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);

function confirmAdjustmentDialog(product: string, current: string, next: string, unit: string) {
  return new Promise<boolean>((resolve) => {
    product = escapeDialogText(product);
    current = escapeDialogText(current);
    next = escapeDialogText(next);
    unit = escapeDialogText(unit);
    const dialog = document.createElement("dialog");
    dialog.className = "fixed inset-0 z-[160] m-auto w-[min(92vw,440px)] rounded-3xl border border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-slate-950/60 dark:border-slate-800 dark:bg-slate-900";
    dialog.innerHTML = `<form method="dialog" class="p-6"><h2 class="text-lg font-black text-slate-950 dark:text-white">Confirmar ajuste de estoque</h2><p class="mt-2 text-sm text-slate-600 dark:text-slate-300">Confira os dados antes de registrar a movimentação.</p><div class="mt-5 rounded-2xl bg-slate-50 p-4 text-sm dark:bg-slate-800"><strong class="block text-slate-950 dark:text-white">${product}</strong><p class="mt-3 text-slate-600 dark:text-slate-300">Saldo atual: <b>${current} ${unit}</b></p><p class="mt-1 text-slate-600 dark:text-slate-300">Novo saldo: <b>${next} ${unit}</b></p></div><div class="mt-6 flex justify-end gap-2"><button value="cancel" class="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-600">Cancelar</button><button value="confirm" class="rounded-xl bg-[var(--primary-color)] px-4 py-2.5 text-sm font-black text-white">Confirmar ajuste</button></div></form>`;
    document.body.append(dialog);
    dialog.addEventListener("close", () => { const confirmed = dialog.returnValue === "confirm"; dialog.remove(); resolve(confirmed); }, { once: true });
    dialog.showModal();
  });
}

export default function StockAdjustmentPanel() {
  const [products, setProducts] = useState<SalesProduct[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SalesProduct | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("ADD");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => { void (async () => { try { setProducts(await getSalesProducts()); } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível carregar os produtos."); } finally { setLoading(false); } })(); }, []);
  const matches = useMemo(() => { const search = query.trim().toLocaleLowerCase("pt-BR"); return !search ? [] : products.filter((product) => [product.name, product.sku, product.barcode, product.reference].filter(Boolean).some((value) => String(value).toLocaleLowerCase("pt-BR").includes(search))).slice(0, 8); }, [products, query]);
  const current = Number(selected?.stock ?? 0);
  const value = parse(amount);
  const next = !Number.isFinite(value) ? current : mode === "ADD" ? current + value : mode === "REMOVE" ? current - value : value;
  const amountLabel = mode === "ADD" ? "Quantidade a adicionar" : mode === "REMOVE" ? "Quantidade a retirar" : "Novo saldo em estoque";

  function select(product: SalesProduct) { setSelected(product); setQuery(""); setAmount(""); setError(""); setMessage(""); }
  async function confirm() {
    if (!selected) return setError("Selecione um produto para ajustar o estoque.");
    if (!Number.isFinite(value) || value < 0) return setError("Informe uma quantidade válida e não negativa.");
    if (mode === "REMOVE" && next < 0) return setError("A retirada não pode deixar o estoque físico negativo.");
    if (next < Number(selected.reservedStock ?? 0)) return setError("O novo saldo não pode ser menor que o estoque reservado em condicionais.");
    if (!await confirmAdjustmentDialog(selected.name, quantity(current), quantity(next), selected.unit)) return;
    setSaving(true); setError("");
    try {
      const updated = await updateSalesProduct(selected.id, { name: selected.name, price: Number(selected.price), stock: next, expectedUpdatedAt: selected.updatedAt, adjustmentReason: note.trim() || undefined });
      setProducts((items) => items.map((item) => item.id === updated.id ? updated : item)); setSelected(updated); setAmount(""); setNote(""); setMessage(`Estoque de ${updated.name} ajustado para ${quantity(Number(updated.stock))} ${updated.unit}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível confirmar o ajuste."); } finally { setSaving(false); }
  }
  function clear() { setSelected(null); setAmount(""); setNote(""); setError(""); setMessage(""); }

  return <><div className="mx-auto max-w-6xl space-y-5"><header className="rounded-2xl border border-[var(--primary-border-light)] bg-[var(--primary-bg-light)] px-5 py-6 sm:px-7"><p className="text-xs font-bold uppercase tracking-wide text-[var(--primary-color)]">Estoque <span className="mx-1 text-slate-400">/</span> Ajuste de estoque</p><div className="mt-2 flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[var(--primary-color)] shadow-sm dark:bg-slate-900"><Wrench className="h-5 w-5" /></span><div><h1 className="text-2xl font-black tracking-tight text-slate-950 dark:text-white">Ajuste de estoque</h1><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Atualize o saldo físico e mantenha o histórico de movimentações.</p></div></div></header><div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,.9fr)]"><section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"><label className="text-sm font-bold">Produto</label><div className="relative mt-2"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Busque por código, descrição ou GTIN" className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-12 text-sm outline-none focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-bg-light)] dark:border-slate-700 dark:bg-slate-800" /><button type="button" onClick={() => setPickerOpen(true)} aria-label="Abrir lista de produtos" className="absolute right-1 top-1/2 -translate-y-1/2 rounded-lg p-2 text-[var(--primary-color)] hover:bg-[var(--primary-bg-light)]"><Search className="h-4 w-4" /></button>{query && <div className="absolute z-10 mt-2 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">{matches.map((product) => <button key={product.id} type="button" onClick={() => select(product)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--primary-bg-light)]"><span><strong className="block text-sm">{product.name}</strong><span className="text-xs text-slate-500">{product.sku || product.barcode || "Sem código"}</span></span><span className="text-xs font-bold">Saldo: {quantity(Number(product.stock))}</span></button>)}{!loading && !matches.length && <p className="p-4 text-sm text-slate-500">Nenhum produto encontrado.</p>}</div>}</div><div className="flex min-h-40 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 dark:border-slate-700 dark:bg-slate-800/40">{selected ? <div className="w-full"><div className="flex items-start justify-between gap-3"><div><p className="font-black text-slate-950 dark:text-white">{selected.name}</p><p className="mt-1 text-xs text-slate-500">{selected.sku || selected.barcode || "Produto sem código"} · Unidade: {selected.unit}</p></div><button type="button" aria-label="Remover produto selecionado" onClick={() => setSelected(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-200"><X className="h-4 w-4" /></button></div><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800"><p className="text-xs text-slate-500">Estoque atual</p><p className="mt-1 text-lg font-black">{quantity(current)}</p></div><div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800"><p className="text-xs text-slate-500">Reservado</p><p className="mt-1 text-lg font-black">{quantity(Number(selected.reservedStock ?? 0))}</p></div></div></div> : <div className="text-center text-slate-500"><PackageOpen className="mx-auto h-8 w-8 text-slate-400" /><p className="mt-3 text-sm font-semibold">Nenhum produto selecionado</p><p className="mt-1 text-xs">Pesquise e escolha um produto para iniciar o ajuste.</p></div>}</div></section><section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"><div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">{modes.map(({ value: choice, label, icon: Icon }) => <button key={choice} type="button" onClick={() => setMode(choice)} className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-xs font-black transition ${mode === choice ? "bg-white text-[var(--primary-color)] shadow-sm dark:bg-slate-900" : "text-slate-500"}`}><Icon className="h-3.5 w-3.5" />{label}</button>)}</div><label className="block text-sm font-bold">{amountLabel}<input value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^0-9,.-]/g, ""))} inputMode="decimal" placeholder="0" className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-xl font-black outline-none focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-bg-light)] dark:border-slate-700 dark:bg-slate-800" /></label>{selected && Number.isFinite(value) && <p className="rounded-xl bg-[var(--primary-bg-light)] p-3 text-sm">Saldo após o ajuste: <strong>{quantity(next)} {selected.unit}</strong></p>}<label className="block text-sm font-bold">Observação <span className="font-normal text-slate-400">(opcional)</span><textarea value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} placeholder="Descreva o motivo do ajuste..." className="mt-2 min-h-24 w-full resize-none rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal outline-none focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-bg-light)] dark:border-slate-700 dark:bg-slate-800" /></label><p className="-mt-3 text-right text-xs text-slate-400">{note.length}/200</p>{error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}{message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">{message}</p>}<div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800"><button type="button" disabled={saving} onClick={clear} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-600 disabled:opacity-50 dark:border-slate-700">Cancelar</button><button type="button" disabled={saving || !selected || !Number.isFinite(value)} onClick={() => void confirm()} className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary-color)] px-4 py-2.5 text-sm font-black text-white disabled:cursor-not-allowed disabled:opacity-50"><Check className="h-4 w-4" />{saving ? "Ajustando..." : "Confirmar ajuste"}</button></div></section></div></div>{pickerOpen && <ProductPicker products={products} getPrice={(product) => Number(product.price)} onSelect={(product) => { select(product); setPickerOpen(false); }} onClose={() => setPickerOpen(false)} />}</>;
}
