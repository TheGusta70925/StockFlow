import { useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Plus,
  Search,
  Trash2,
  X
} from "lucide-react";
import {
  formatBRL,
  formatBRNumber,
  getProductStatus,
  PRODUCT_CATEGORIES
} from "../../data/seedData";
import { ProductThumb } from "../../components/ProductThumb";
function EstoqueView({
  products,
  warehouse,
  globalSearch,
  initialStatusFilter = "todos",
  onAddProduct,
  onDeleteProduct,
  onQuickRestock,
  onQuickWithdraw,
  onUpdateMinStock
}) {
  const [statusFilter, setStatusFilter] = useState(
    initialStatusFilter
  );
  const [categoryFilter, setCategoryFilter] = useState("Todas");
  const [localSearch, setLocalSearch] = useState("");
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSku, setNewSku] = useState("");
  const [newCategory, setNewCategory] = useState(PRODUCT_CATEGORIES[0]);
  const [newWarehouse, setNewWarehouse] = useState(
    warehouse === "Dep\xF3sito 2" ? "Dep\xF3sito 2" : "Dep\xF3sito Central"
  );
  const [newQty, setNewQty] = useState(10);
  const [newMin, setNewMin] = useState(8);
  const [newPrice, setNewPrice] = useState(99);
  const [newLocation, setNewLocation] = useState("Corredor A \xB7 Prateleira 1");
  const [formError, setFormError] = useState("");
  const effectiveSearch = (localSearch || globalSearch).trim().toLowerCase();
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (warehouse !== "Todos os Dep\xF3sitos" && p.warehouse !== warehouse) return false;
      if (categoryFilter !== "Todas" && p.category !== categoryFilter) return false;
      const status = getProductStatus(p);
      if (statusFilter === "alertas" && status === "normal") return false;
      if (statusFilter !== "todos" && statusFilter !== "alertas" && status !== statusFilter) {
        return false;
      }
      if (effectiveSearch) {
        const hit = p.name.toLowerCase().includes(effectiveSearch) || p.sku.toLowerCase().includes(effectiveSearch) || p.category.toLowerCase().includes(effectiveSearch) || p.location.toLowerCase().includes(effectiveSearch);
        if (!hit) return false;
      }
      return true;
    });
  }, [products, warehouse, categoryFilter, statusFilter, effectiveSearch]);
  const summary = useMemo(() => {
    const scope = warehouse === "Todos os Dep\xF3sitos" ? products : products.filter((p) => p.warehouse === warehouse);
    const totalUnits = scope.reduce((acc, p) => acc + p.quantity, 0);
    const totalValue = scope.reduce((acc, p) => acc + p.quantity * p.unitPrice, 0);
    const alertCount = scope.filter((p) => getProductStatus(p) !== "normal").length;
    return { totalSkus: scope.length, totalUnits, totalValue, alertCount };
  }, [products, warehouse]);
  const handleCreateProduct = (e) => {
    e.preventDefault();
    if (!newName.trim() || !newSku.trim()) {
      setFormError("Preencha o nome e o SKU do produto.");
      return;
    }
    if (products.some((p) => p.sku.toLowerCase() === newSku.trim().toLowerCase())) {
      setFormError("J\xE1 existe um produto cadastrado com este SKU.");
      return;
    }
    onAddProduct({
      name: newName.trim(),
      sku: newSku.trim().toUpperCase(),
      category: newCategory,
      warehouse: newWarehouse,
      quantity: Math.max(0, Number(newQty) || 0),
      minStock: Math.max(1, Number(newMin) || 1),
      unitPrice: Math.max(0, Number(newPrice) || 0),
      location: newLocation.trim() || "Corredor A \xB7 Prateleira 1",
      illustration: "generic"
    });
    setIsNewModalOpen(false);
    setNewName("");
    setNewSku("");
    setFormError("");
  };
  const tabs = [
    { key: "todos", label: "Todos" },
    { key: "alertas", label: "Alertas" },
    { key: "esgotado", label: "Esgotados" },
    { key: "baixo", label: "Baixo" },
    { key: "normal", label: "Normal" }
  ];
  return <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] text-on-surface">
            Estoque
          </h1>
          <p className="text-[14px] text-on-surface-variant">
            Catálogo completo de produtos em {warehouse}
          </p>
        </div>

        <button
    type="button"
    onClick={() => {
      setNewWarehouse(warehouse === "Dep\xF3sito 2" ? "Dep\xF3sito 2" : "Dep\xF3sito Central");
      setFormError("");
      setIsNewModalOpen(true);
    }}
    className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0"
  >
          <Plus className="w-4 h-4" />
          Novo Produto
        </button>
      </section>

      {
    /* Summary strip */
  }
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-surface-lowest border border-outline-variant p-4">
          <span className="text-[12px] text-on-surface-variant">SKUs listados</span>
          <p className="font-headline text-[24px] text-on-surface tabular-nums mt-0.5">
            {formatBRNumber(summary.totalSkus)}
          </p>
        </div>
        <div className="rounded-xl bg-surface-lowest border border-outline-variant p-4">
          <span className="text-[12px] text-on-surface-variant">Unidades em saldo</span>
          <p className="font-headline text-[24px] text-on-surface tabular-nums mt-0.5">
            {formatBRNumber(summary.totalUnits)}
          </p>
        </div>
        <div className="rounded-xl bg-surface-lowest border border-outline-variant p-4">
          <span className="text-[12px] text-on-surface-variant">Valor em estoque</span>
          <p className="font-headline text-[24px] text-on-surface tabular-nums mt-0.5">
            {formatBRL(summary.totalValue)}
          </p>
        </div>
        <div className="rounded-xl bg-alert-surface border border-outline-variant p-4">
          <span className="text-[12px] text-on-alert-surface">Abaixo do mínimo</span>
          <p className="font-headline text-[24px] text-error tabular-nums mt-0.5">
            {formatBRNumber(summary.alertCount)}
          </p>
        </div>
      </section>

      {
    /* Filters & Table */
  }
      <section className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-surface-low border border-outline-variant overflow-x-auto no-scrollbar">
            {tabs.map((tab) => {
    const active = statusFilter === tab.key;
    return <button
      key={tab.key}
      type="button"
      onClick={() => setStatusFilter(tab.key)}
      className={`px-3 py-1.5 rounded-md text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 ${active ? "bg-surface-lowest text-on-nav-active-bg shadow-xs" : "text-on-surface-variant hover:text-on-surface"}`}
    >
                  {tab.label}
                </button>;
  })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 px-3 h-9 rounded-lg bg-surface border border-outline-variant focus-within:border-brand-terracotta">
              <Search className="w-4 h-4 text-on-surface-variant shrink-0" />
              <input
    type="text"
    value={localSearch}
    onChange={(e) => setLocalSearch(e.target.value)}
    placeholder="Filtrar catálogo..."
    aria-label="Filtrar catálogo de produtos"
    className="bg-transparent text-[13px] text-on-surface placeholder:text-on-surface-variant focus:outline-none w-40 sm:w-48"
  />
            </div>

            <select
    value={categoryFilter}
    onChange={(e) => setCategoryFilter(e.target.value)}
    aria-label="Filtrar por categoria"
    className="h-9 px-3 rounded-lg border border-outline-variant bg-surface text-[13px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  >
              <option value="Todas">Todas as categorias</option>
              {PRODUCT_CATEGORIES.map((cat) => <option key={cat} value={cat}>
                  {cat}
                </option>)}
            </select>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-outline-variant text-on-surface-variant text-[12px] font-semibold">
                <th scope="col" className="py-2.5 px-2.5">Produto / SKU</th>
                <th scope="col" className="py-2.5 px-2.5">Categoria</th>
                <th scope="col" className="py-2.5 px-2.5">Depósito / Endereço</th>
                <th scope="col" className="py-2.5 px-2.5 text-right">Saldo</th>
                <th scope="col" className="py-2.5 px-2.5 text-right">Mínimo</th>
                <th scope="col" className="py-2.5 px-2.5 text-right">Valor Unit.</th>
                <th scope="col" className="py-2.5 px-2.5 text-center">Status</th>
                <th scope="col" className="py-2.5 px-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filteredProducts.length === 0 ? <tr>
                  <td colSpan={8} className="py-10 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-[14px] font-semibold text-on-surface">
                        Nenhum produto encontrado
                      </p>
                      <p className="text-[12px] text-on-surface-variant">
                        Altere os filtros ou cadastre um novo SKU no depósito.
                      </p>
                      <button
    type="button"
    onClick={() => {
      setStatusFilter("todos");
      setCategoryFilter("Todas");
      setLocalSearch("");
    }}
    className="mt-1 px-4 py-1.5 rounded-lg border border-outline-variant text-[13px] font-semibold text-on-surface hover:bg-surface-low"
  >
                        Limpar filtros
                      </button>
                    </div>
                  </td>
                </tr> : filteredProducts.map((product) => {
    const status = getProductStatus(product);
    return <tr key={product.id} className="hover:bg-surface-low transition-colors">
                      <td className="py-3 px-2.5">
                        <div className="flex items-center gap-3">
                          <ProductThumb
      name={product.name}
      imageUrl={product.imageUrl}
      illustration={product.illustration}
    />
                          <div className="flex flex-col min-w-0">
                            <span className="text-[13px] font-semibold text-on-surface truncate">
                              {product.name}
                            </span>
                            <span className="font-mono text-[11px] text-on-surface-variant">
                              SKU: {product.sku}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-[12px] text-on-surface-variant">
                        {product.category}
                      </td>
                      <td className="py-3 px-2.5">
                        <div className="flex flex-col text-[12px]">
                          <span className="text-on-surface font-medium">{product.warehouse}</span>
                          <span className="text-on-surface-variant">{product.location}</span>
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-right text-[14px] font-semibold text-on-surface tabular-nums">
                        {formatBRNumber(product.quantity)}
                      </td>
                      <td className="py-3 px-2.5 text-right">
                        <input
      type="number"
      min={1}
      aria-label={`Estoque m\xEDnimo de ${product.name}`}
      value={product.minStock}
      onChange={(e) => {
        const val = Math.max(1, Number(e.target.value) || 1);
        onUpdateMinStock(product.id, val);
      }}
      className="w-16 h-8 px-2 text-right rounded-md border border-outline-variant bg-surface text-[12px] text-on-surface tabular-nums focus:border-brand-terracotta focus:outline-none"
    />
                      </td>
                      <td className="py-3 px-2.5 text-right text-[12px] text-on-surface tabular-nums whitespace-nowrap">
                        {formatBRL(product.unitPrice)}
                      </td>
                      <td className="py-3 px-2.5 text-center">
                        <span
      className={`inline-flex items-center justify-center min-w-[74px] px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${status === "esgotado" ? "bg-error text-on-error" : status === "baixo" ? "bg-warning text-on-warning" : "bg-success text-on-success"}`}
    >
                          {status === "esgotado" ? "Esgotado" : status === "baixo" ? "Baixo" : "Normal"}
                        </span>
                      </td>
                      <td className="py-3 px-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
      type="button"
      onClick={() => onQuickRestock(product)}
      title="Registrar entrada"
      aria-label={`Registrar entrada para ${product.name}`}
      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-outline-variant bg-surface-lowest hover:bg-success-container hover:text-on-success-container text-on-surface text-[12px] font-medium transition-colors whitespace-nowrap shrink-0"
    >
                            <ArrowDownToLine className="w-3.5 h-3.5" />
                            Entrada
                          </button>
                          <button
      type="button"
      disabled={product.quantity <= 0}
      onClick={() => onQuickWithdraw(product.id)}
      title="Registrar saída"
      aria-label={`Registrar sa\xEDda para ${product.name}`}
      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-outline-variant bg-surface-lowest hover:bg-nav-active-bg hover:text-on-nav-active-bg text-on-surface text-[12px] font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
    >
                            <ArrowUpFromLine className="w-3.5 h-3.5" />
                            Saída
                          </button>
                          <button
      type="button"
      onClick={() => onDeleteProduct(product.id)}
      title="Remover produto"
      aria-label={`Remover ${product.name}`}
      className="w-8 h-8 rounded-md border border-transparent hover:border-error/30 hover:bg-error-container/40 text-on-surface-variant hover:text-error flex items-center justify-center transition-colors shrink-0"
    >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>;
  })}
            </tbody>
          </table>
        </div>
      </section>

      {
    /* Modal: Novo Produto */
  }
      {isNewModalOpen && <div
    className="fixed inset-0 z-50 bg-scrim flex items-center justify-center p-4"
    onClick={(e) => {
      if (e.target === e.currentTarget) setIsNewModalOpen(false);
    }}
  >
          <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="novo-produto-title"
    className="w-full max-w-lg rounded-xl bg-surface-lowest border border-outline-variant p-6 shadow-xl flex flex-col gap-4"
  >
            <div className="flex items-center justify-between gap-3">
              <h2
    id="novo-produto-title"
    className="font-headline text-[22px] text-on-surface"
  >
                Novo Produto
              </h2>
              <button
    type="button"
    onClick={() => setIsNewModalOpen(false)}
    aria-label="Fechar"
    className="w-9 h-9 rounded-lg border border-outline-variant hover:bg-surface-low flex items-center justify-center"
  >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="flex flex-col gap-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label htmlFor="prod-name" className="text-[12px] font-semibold text-on-surface">
                    Nome do produto
                  </label>
                  <input
    id="prod-name"
    type="text"
    value={newName}
    onChange={(e) => setNewName(e.target.value)}
    placeholder="Ex: Adaptador DisplayPort"
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-sku" className="text-[12px] font-semibold text-on-surface">
                    SKU
                  </label>
                  <input
    id="prod-sku"
    type="text"
    value={newSku}
    onChange={(e) => setNewSku(e.target.value)}
    placeholder="ADP-090"
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] font-mono text-on-surface uppercase focus:border-brand-terracotta focus:outline-none"
  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-cat" className="text-[12px] font-semibold text-on-surface">
                    Categoria
                  </label>
                  <select
    id="prod-cat"
    value={newCategory}
    onChange={(e) => setNewCategory(e.target.value)}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  >
                    {PRODUCT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-wh" className="text-[12px] font-semibold text-on-surface">
                    Depósito
                  </label>
                  <select
    id="prod-wh"
    value={newWarehouse}
    onChange={(e) => setNewWarehouse(e.target.value)}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  >
                    <option value="Depósito Central">Depósito Central</option>
                    <option value="Depósito 2">Depósito 2</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-qty" className="text-[12px] font-semibold text-on-surface">
                    Saldo inicial
                  </label>
                  <input
    id="prod-qty"
    type="number"
    min={0}
    value={newQty}
    onChange={(e) => setNewQty(Number(e.target.value))}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] tabular-nums text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-min" className="text-[12px] font-semibold text-on-surface">
                    Estoque mínimo
                  </label>
                  <input
    id="prod-min"
    type="number"
    min={1}
    value={newMin}
    onChange={(e) => setNewMin(Number(e.target.value))}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] tabular-nums text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-price" className="text-[12px] font-semibold text-on-surface">
                    Preço unit. (R$)
                  </label>
                  <input
    id="prod-price"
    type="number"
    min={0}
    step="0.01"
    value={newPrice}
    onChange={(e) => setNewPrice(Number(e.target.value))}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] tabular-nums text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="prod-loc" className="text-[12px] font-semibold text-on-surface">
                  Localização no depósito
                </label>
                <input
    id="prod-loc"
    type="text"
    value={newLocation}
    onChange={(e) => setNewLocation(e.target.value)}
    placeholder="Corredor A · Prateleira 1"
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
              </div>

              {formError && <p
    role="alert"
    className="text-[13px] font-medium text-error bg-error-container/50 border border-error/30 rounded-lg px-3 py-2"
  >
                  {formError}
                </p>}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
    type="button"
    onClick={() => setIsNewModalOpen(false)}
    className="h-10 px-4 rounded-lg border border-outline-variant text-[14px] font-semibold text-on-surface hover:bg-surface-low"
  >
                  Cancelar
                </button>
                <button
    type="submit"
    className="h-10 px-5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-[14px] font-semibold transition-colors"
  >
                  Cadastrar Produto
                </button>
              </div>
            </form>
          </div>
        </div>}
    </div>;
}
export {
  EstoqueView
};
