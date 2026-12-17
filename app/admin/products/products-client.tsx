"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  GripVertical,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { buildProductSlug } from "../../../lib/slug-utils.mjs";
import type { CategoryFilterDef, CategoryNode } from "../categories/categories-client";
import { ConfirmDialog } from "../components/confirm-dialog";
import { RichTextEditor } from "../components/rich-text-editor";

type MediaItem = {
  id?: string;
  key_400: string;
  key_800: string;
  key_1600: string;
  url400: string;
  url800: string;
  url1600: string;
  alt_text: string;
  width?: number | null;
  height?: number | null;
  is_placeholder?: boolean;
};

type UploadProgressItem = {
  id: string;
  name: string;
  percent: number;
  error?: string;
};

type BrandOption = {
  id: string;
  name: string;
  slug: string;
  status: string;
};

type SellerRow = {
  id: string;
  name: string;
  kind: string;
  business_name?: string | null;
  full_address?: string | null;
  customer_care_phone?: string | null;
  customer_care_email?: string | null;
  website?: string | null;
  gstin?: string | null;
  msme_number?: string | null;
};

type AdminProductRow = {
  id: string;
  name: string;
  brand: string | null;
  mpn: string | null;
  slug: string;
  code: string;
  status: string;
  rejection_reason: string | null;
  price_paise: number | null;
  mrp_paise: number | null;
  stock_qty: number;
  sku: string | null;
  primary_category_id: string | null;
  category_name: string | null;
  category_number: number | null;
  seller_name: string | null;
  cover_media: MediaItem | null;
  missing_checklist?: string[];
};

function generateClientCode10(): string {
  const chars = "23456789abcdefghjkmnpqrstuvwxyz";
  let out = "";
  for (let i = 0; i < 10; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function formatPaiseINR(paise: number | null) {
  if (!paise) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

function statusBadgeClass(status: string) {
  switch (status) {
    case "Live":
      return "admin-badge admin-badge-live";
    case "Pending review":
      return "admin-badge admin-badge-pending";
    case "Rejected":
      return "admin-badge admin-badge-rejected";
    default:
      return "admin-badge admin-badge-draft";
  }
}

export function ProductsClient({
  initialProducts,
  initialTotal,
  flatCategories,
  sellers: initialSellers,
  initialBrands,
  siteName,
  canManageAll,
  canManageOwn,
  canApprove,
  canManageBrands,
  userSellerId,
}: {
  initialProducts: AdminProductRow[];
  initialTotal: number;
  flatCategories: CategoryNode[];
  sellers: SellerRow[];
  initialBrands: BrandOption[];
  siteName: string;
  canManageAll: boolean;
  canManageOwn: boolean;
  canApprove: boolean;
  canManageBrands: boolean;
  userSellerId: string | null;
}) {
  const [products, setProducts] = useState<AdminProductRow[]>(initialProducts);
  const [total, setTotal] = useState(initialTotal);
  const [brands, setBrands] = useState<BrandOption[]>(initialBrands);
  const [sellers, setSellers] = useState<SellerRow[]>(initialSellers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sellerFilter, setSellerFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Edit / Create modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [reservedCode, setReservedCode] = useState<string>("");
  const [formName, setFormName] = useState("");
  const [formBrandId, setFormBrandId] = useState("");
  const [formBrandText, setFormBrandText] = useState("");
  const [newBrandName, setNewBrandName] = useState("");
  const [formMpn, setFormMpn] = useState("");
  const [formGtin, setFormGtin] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formSellerId, setFormSellerId] = useState("");
  const [formPrimaryCatId, setFormPrimaryCatId] = useState("");
  const [formAdditionalCatIds, setFormAdditionalCatIds] = useState<string[]>([]);
  const [formKeyFeatures, setFormKeyFeatures] = useState<string[]>(["", "", ""]);
  const [formMrpRupees, setFormMrpRupees] = useState("");
  const [formPriceRupees, setFormPriceRupees] = useState("");
  const [formStockQty, setFormStockQty] = useState("0");
  const [formMoq, setFormMoq] = useState("1");
  const [formSku, setFormSku] = useState("");
  const [formDescHtml, setFormDescHtml] = useState("");
  const [formSpecs, setFormSpecs] = useState<Record<string, unknown>>({});
  const [additionalSpecs, setAdditionalSpecs] = useState<{ key: string; value: string }[]>([]);
  const [formInTheBox, setFormInTheBox] = useState("");
  const [formWarrantyPeriod, setFormWarrantyPeriod] = useState("");
  const [formWarrantyTerms, setFormWarrantyTerms] = useState("");
  const [formReturnPolicy, setFormReturnPolicy] = useState("");
  const [formDeliveryInfo, setFormDeliveryInfo] = useState("");
  const [formGenericName, setFormGenericName] = useState("");
  const [formManufacturerName, setFormManufacturerName] = useState("");
  const [formManufacturerAddr, setFormManufacturerAddr] = useState("");
  const [formIsImported, setFormIsImported] = useState(false);
  const [formPackerName, setFormPackerName] = useState("");
  const [formPackerAddr, setFormPackerAddr] = useState("");
  const [formCountryOrigin, setFormCountryOrigin] = useState("India");
  const [formNetQuantity, setFormNetQuantity] = useState("");
  const [formConsumerCare, setFormConsumerCare] = useState("");
  const [formMfgDate, setFormMfgDate] = useState("");
  const [formCertifications, setFormCertifications] = useState("");
  const [formHsn, setFormHsn] = useState("");
  const [formGstRate, setFormGstRate] = useState("");
  const [formDatasheetKey, setFormDatasheetKey] = useState("");
  const [formDatasheetUrl, setFormDatasheetUrl] = useState("");
  const [formDatasheetName, setFormDatasheetName] = useState("");
  const [formSourceLinks, setFormSourceLinks] = useState<string[]>([""]);
  const [formSpecsVerified, setFormSpecsVerified] = useState(false);
  const [verifiedInfo, setVerifiedInfo] = useState("");
  const [formMetaTitle, setFormMetaTitle] = useState("");
  const [formMetaDesc, setFormMetaDesc] = useState("");
  const [formMedia, setFormMedia] = useState<MediaItem[]>([]);
  const [uploadQueue, setUploadQueue] = useState<UploadProgressItem[]>([]);
  const [dragMediaIdx, setDragMediaIdx] = useState<number | null>(null);
  const [removeMediaIdx, setRemoveMediaIdx] = useState<number | null>(null);
  const [formRejectionNote, setFormRejectionNote] = useState("");
  const [primaryCatSearch, setPrimaryCatSearch] = useState("");
  const [addCatSearch, setAddCatSearch] = useState("");
  const [priceHistory, setPriceHistory] = useState<{ price_paise: number; mrp_paise: number | null; recorded_at: string }[]>([]);

  // Seller compliance modal
  const [sellerModalOpen, setSellerModalOpen] = useState(false);
  const [editSellerId, setEditSellerId] = useState("");
  const [scBusinessName, setScBusinessName] = useState("");
  const [scFullAddr, setScFullAddr] = useState("");
  const [scPhone, setScPhone] = useState("");
  const [scEmail, setScEmail] = useState("");
  const [scWebsite, setScWebsite] = useState("");
  const [scGstin, setScGstin] = useState("");
  const [scMsme, setScMsme] = useState("");

  // Reject / Delete dialogs
  const [rejectTarget, setRejectTarget] = useState<AdminProductRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AdminProductRow | null>(null);

  const catById = useMemo(() => {
    const map = new Map<string, CategoryNode>();
    for (const c of flatCategories) map.set(c.id, c);
    return map;
  }, [flatCategories]);

  const leafCategories = useMemo(() => {
    const parentIds = new Set(
      flatCategories.map((c) => c.parent).filter(Boolean) as string[],
    );
    return flatCategories
      .filter((c) => !parentIds.has(c.id))
      .map((c) => {
        const parts: string[] = [];
        let curr: CategoryNode | undefined = c;
        while (curr) {
          parts.unshift(curr.name);
          curr = curr.parent ? catById.get(curr.parent) : undefined;
        }
        return { ...c, pathLabel: parts.join(" > ") };
      });
  }, [flatCategories, catById]);

  const selectedCategory = useMemo(
    () => (formPrimaryCatId ? catById.get(formPrimaryCatId) : undefined),
    [formPrimaryCatId, catById],
  );

  const selectedCategoryFilters: CategoryFilterDef[] = useMemo(
    () => selectedCategory?.inherited_filters || [],
    [selectedCategory],
  );

  const groupedCategoryFilters = useMemo(() => {
    const groups: Record<string, CategoryFilterDef[]> = {
      General: [],
      Electrical: [],
      Physical: [],
      Certifications: [],
    };
    for (const f of selectedCategoryFilters) {
      if (f.name.toLowerCase() === "brand") continue;
      const grp = f.spec_group && groups[f.spec_group] ? f.spec_group : "General";
      groups[grp].push(f);
    }
    return groups;
  }, [selectedCategoryFilters]);

  const currentSellerRow = useMemo(() => {
    const id = formSellerId || userSellerId || "folio";
    return sellers.find((s) => s.id === id) || sellers[0] || null;
  }, [formSellerId, userSellerId, sellers]);

  const formMissingChecklist = useMemo(() => {
    const missing: string[] = [];
    const realImgs = formMedia.filter((m) => !m.is_placeholder);
    if (realImgs.length < 1) missing.push("At least 1 uploaded photo");
    if (formName.trim().length < 2) missing.push("Title");
    if (!formBrandId && !formBrandText.trim()) missing.push("Brand");
    const pVal = Number(formPriceRupees);
    const mVal = Number(formMrpRupees);
    if (!Number.isFinite(pVal) || pVal <= 0) missing.push("Selling price (₹)");
    if (!Number.isFinite(mVal) || mVal <= 0) missing.push("MRP (₹)");
    else if (Number.isFinite(pVal) && mVal < pVal) missing.push("MRP >= selling price");
    if (formStockQty === "" || Number(formStockQty) < 0) missing.push("Stock quantity");
    if (!currentSellerRow) {
      missing.push("Seller");
    } else {
      if (!currentSellerRow.business_name?.trim()) missing.push("Seller business name");
      if (!currentSellerRow.full_address?.trim()) missing.push("Seller full address");
      if (!currentSellerRow.customer_care_phone?.trim()) missing.push("Seller customer care phone");
      if (!currentSellerRow.customer_care_email?.trim()) missing.push("Seller customer care email");
      if (!currentSellerRow.gstin?.trim() && !currentSellerRow.msme_number?.trim()) {
        missing.push("Seller GSTIN or MSME number");
      }
    }
    if (!formCountryOrigin.trim()) missing.push("Country of origin");
    if (!formManufacturerName.trim() || !formManufacturerAddr.trim()) {
      missing.push("Manufacturer name & address");
    }
    if (formIsImported && (!formPackerName.trim() || !formPackerAddr.trim())) {
      missing.push("Packer/importer name & address");
    }
    if (!formNetQuantity.trim()) missing.push("Net quantity");
    if (!formSpecsVerified) missing.push("Specs verified checkbox");
    return missing;
  }, [
    formMedia,
    formName,
    formBrandId,
    formBrandText,
    formPriceRupees,
    formMrpRupees,
    formStockQty,
    currentSellerRow,
    formCountryOrigin,
    formManufacturerName,
    formManufacturerAddr,
    formIsImported,
    formPackerName,
    formPackerAddr,
    formNetQuantity,
    formSpecsVerified,
  ]);

  async function loadProducts(
    nextPage = 1,
    nextStatus = statusFilter,
    nextSearch = search,
    nextCat = categoryFilter,
    nextSeller = sellerFilter,
  ) {
    const params = new URLSearchParams();
    params.set("page", String(nextPage));
    if (nextStatus) params.set("status", nextStatus);
    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    if (nextCat) params.set("categoryId", nextCat);
    if (nextSeller) params.set("sellerId", nextSeller);
    const res = await fetch(`/api/admin/products?${params.toString()}`);
    const data = await res.json();
    if (res.ok) {
      setProducts(data.items);
      setTotal(data.total);
      setPage(data.page);
      setSelectedIds([]);
    }
  }

  function resetFormForNew() {
    const code = generateClientCode10();
    setEditingId(null);
    setEditingCode(null);
    setReservedCode(code);
    setFormName("");
    setFormBrandId(brands.find((b) => b.status === "Approved")?.id || "");
    setFormBrandText(brands.find((b) => b.status === "Approved")?.name || "");
    setFormMpn("");
    setFormGtin("");
    setFormSlug("");
    setFormSellerId(userSellerId || sellers[0]?.id || "folio");
    setFormPrimaryCatId(leafCategories[0]?.id || "");
    setFormAdditionalCatIds([]);
    setFormKeyFeatures(["", "", ""]);
    setFormMrpRupees("");
    setFormPriceRupees("");
    setFormStockQty("0");
    setFormMoq("1");
    setFormSku("");
    setFormDescHtml("");
    setFormSpecs({});
    setAdditionalSpecs([]);
    setFormInTheBox("");
    setFormWarrantyPeriod("");
    setFormWarrantyTerms("");
    setFormReturnPolicy("");
    setFormDeliveryInfo("");
    setFormGenericName("");
    setFormManufacturerName("");
    setFormManufacturerAddr("");
    setFormIsImported(false);
    setFormPackerName("");
    setFormPackerAddr("");
    setFormCountryOrigin("India");
    setFormNetQuantity("1 piece");
    setFormConsumerCare("");
    setFormMfgDate("");
    setFormCertifications("");
    setFormHsn("");
    setFormGstRate("");
    setFormDatasheetKey("");
    setFormDatasheetUrl("");
    setFormDatasheetName("");
    setFormSourceLinks([""]);
    setFormSpecsVerified(false);
    setVerifiedInfo("");
    setFormMetaTitle("");
    setFormMetaDesc("");
    setFormMedia([]);
    setUploadQueue([]);
    setFormRejectionNote("");
    setPriceHistory([]);
    setError("");
    setModalOpen(true);
  }

  async function openEditProduct(id: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/products/${id}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load product.");
        return;
      }
      const p = data.product;
      setEditingId(p.id);
      setEditingCode(p.code);
      setReservedCode(p.code);
      setFormName(p.name || "");
      setFormBrandId(p.brand_id || "");
      setFormBrandText(p.brand || "");
      setFormMpn(p.mpn || "");
      setFormGtin(p.gtin || "");
      setFormSlug(p.slug || "");
      setFormSellerId(p.seller_id || userSellerId || "folio");
      setFormPrimaryCatId(p.primary_category_id || leafCategories[0]?.id || "");
      setFormAdditionalCatIds(p.additional_category_ids || []);
      const kf = Array.isArray(p.key_features) ? p.key_features : [];
      setFormKeyFeatures(kf.length ? kf : ["", "", ""]);
      setFormPriceRupees(p.price_paise ? String(p.price_paise / 100) : "");
      setFormMrpRupees(p.mrp_paise ? String(p.mrp_paise / 100) : "");
      setFormStockQty(String(p.stock_qty ?? 0));
      setFormMoq(String(p.moq ?? 1));
      setFormSku(p.sku || "");
      setFormDescHtml(p.description_html || p.description || "");
      const specsObj = p.specs && typeof p.specs === "object" ? p.specs : {};
      setFormSpecs(specsObj);

      const catFilters = catById.get(p.primary_category_id || "")?.inherited_filters || [];
      const knownKeys = new Set(catFilters.map((f) => f.name));
      const extras = Object.entries(specsObj)
        .filter(([k]) => !knownKeys.has(k))
        .map(([key, val]) => ({ key, value: Array.isArray(val) ? val.join(", ") : String(val ?? "") }));
      setAdditionalSpecs(extras);

      setFormInTheBox(p.in_the_box || "");
      setFormWarrantyPeriod(p.warranty_period || "");
      setFormWarrantyTerms(p.warranty_terms || "");
      setFormReturnPolicy(p.return_policy || "");
      setFormDeliveryInfo(p.delivery_info || "");
      setFormGenericName(p.generic_name || "");
      setFormManufacturerName(p.manufacturer_name || "");
      setFormManufacturerAddr(p.manufacturer_address || "");
      setFormIsImported(Boolean(p.is_imported));
      setFormPackerName(p.packer_importer_name || "");
      setFormPackerAddr(p.packer_importer_address || "");
      setFormCountryOrigin(p.country_of_origin || "India");
      setFormNetQuantity(p.net_quantity || "");
      setFormConsumerCare(p.consumer_care || "");
      setFormMfgDate(p.mfg_month_year || "");
      setFormCertifications(p.certifications || "");
      setFormHsn(p.hsn_code || "");
      setFormGstRate(p.gst_rate !== null && p.gst_rate !== undefined ? String(p.gst_rate) : "");
      setFormDatasheetKey(p.datasheet_key || "");
      setFormDatasheetUrl(p.datasheet_url || "");
      setFormDatasheetName(p.datasheet_name || "");
      const srcs = Array.isArray(p.source_links) ? p.source_links : [];
      setFormSourceLinks(srcs.length ? srcs : [""]);
      setFormSpecsVerified(Boolean(p.specs_verified));
      setVerifiedInfo(
        p.specs_verified && p.verified_by_name
          ? `Verified by ${p.verified_by_name}${p.verified_at ? ` on ${new Date(p.verified_at).toLocaleDateString()}` : ""}`
          : "",
      );
      setFormMetaTitle(p.meta_title || "");
      setFormMetaDesc(p.meta_description || "");
      setFormMedia(Array.isArray(p.media) ? p.media : []);
      setFormRejectionNote(p.status === "Rejected" ? p.rejection_reason || "" : "");
      setPriceHistory(p.price_history || []);
      setModalOpen(true);
    } finally {
      setBusy(false);
    }
  }

  function applyTitleTemplate() {
    const tpl = selectedCategory?.title_template?.trim();
    if (!tpl) {
      setError("This category does not have a title template configured yet.");
      return;
    }
    const brandName = brands.find((b) => b.id === formBrandId)?.name || formBrandText || "";
    const replacements: Record<string, string> = {
      brand: brandName,
      model: formMpn || formSku || "",
    };
    for (const [k, v] of Object.entries(formSpecs)) {
      replacements[k.toLowerCase()] = Array.isArray(v) ? v.join(" ") : String(v ?? "");
    }
    const filled = tpl
      .replace(/\{([^}]+)\}/g, (_, key: string) => {
        const lower = key.trim().toLowerCase();
        if (lower in replacements) return replacements[lower];
        // Fuzzy fallback for partial token match like {Max discharge} vs "Max discharge"
        const matchKey = Object.keys(replacements).find((rk) => rk.includes(lower) || lower.includes(rk));
        return matchKey ? replacements[matchKey] : "";
      })
      .replace(/\s+/g, " ")
      .replace(/\s+,/g, ",")
      .replace(/,\s*$/g, "")
      .trim();
    setFormName(filled);
    if (!editingId) setFormSlug(buildProductSlug({ brand: brandName, title: filled }));
  }

  async function handleSuggestOrCreateBrand() {
    const name = newBrandName.trim();
    if (!name) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to add brand.");
      } else {
        setBrands((prev) => [...prev, data.brand]);
        setFormBrandId(data.brand.id);
        setFormBrandText(data.brand.name);
        setNewBrandName("");
        setNotice(
          canManageBrands
            ? `Brand "${data.brand.name}" added.`
            : `Suggested brand "${data.brand.name}" (pending approval).`,
        );
      }
    } finally {
      setBusy(false);
    }
  }

  function uploadFileWithProgress(
    file: File,
    kind: "product" | "datasheet",
    slotIndex: number,
  ): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
      const queueId = `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setUploadQueue((prev) => [...prev, { id: queueId, name: file.name, percent: 5 }]);

      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/admin/upload");
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          const pct = Math.min(95, Math.round((ev.loaded / ev.total) * 100));
          setUploadQueue((prev) =>
            prev.map((q) => (q.id === queueId ? { ...q, percent: pct } : q)),
          );
        }
      };
      xhr.onload = () => {
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(xhr.responseText || "{}");
        } catch {
          // ignore parse err
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          setUploadQueue((prev) => prev.filter((q) => q.id !== queueId));
          resolve(parsed);
        } else {
          const msg = String(parsed.error || "Upload failed.");
          setUploadQueue((prev) =>
            prev.map((q) => (q.id === queueId ? { ...q, percent: 100, error: msg } : q)),
          );
          reject(new Error(msg));
        }
      };
      xhr.onerror = () => {
        setUploadQueue((prev) => prev.filter((q) => q.id !== queueId));
        reject(new Error("Network error during upload."));
      };

      const fd = new FormData();
      fd.append("kind", kind);
      fd.append("productCode", reservedCode || editingCode || "draft");
      fd.append("slug", formSlug || buildProductSlug({ title: formName || "product" }));
      fd.append("index", String(slotIndex));
      fd.append("file", file);
      xhr.send(fd);
    });
  }

  async function handlePhotoFiles(files: FileList | File[]) {
    const incoming = Array.from(files);
    if (!incoming.length) return;
    if (formMedia.length + incoming.length > 10) {
      setError(`You can upload at most 10 images per product (currently ${formMedia.length}).`);
      return;
    }
    setError("");

    const results: MediaItem[] = [];
    for (let i = 0; i < incoming.length; i++) {
      const f = incoming[i];
      const slotIndex = formMedia.length + i + 1;
      try {
        const res = await uploadFileWithProgress(f, "product", slotIndex);
        results.push({
          key_400: String(res.key400),
          key_800: String(res.key800),
          key_1600: String(res.key1600),
          url400: String(res.url400),
          url800: String(res.url800),
          url1600: String(res.url1600),
          alt_text: `${formName.trim() || "Product"} – image ${formMedia.length + results.length + 1}`,
          width: typeof res.width === "number" ? res.width : null,
          height: typeof res.height === "number" ? res.height : null,
          is_placeholder: false,
        });
      } catch (err) {
        setError((err as Error).message || "Failed to upload one or more images.");
      }
    }

    if (results.length > 0) {
      setFormMedia((prev) => [...prev, ...results]);
    }
  }

  async function handleDatasheetUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const res = await uploadFileWithProgress(file, "datasheet", 1);
      setFormDatasheetKey(String(res.key || ""));
      setFormDatasheetUrl(String(res.url || ""));
      setFormDatasheetName(String(res.name || file.name));
    } catch (err) {
      setError((err as Error).message || "Datasheet PDF upload failed.");
    } finally {
      e.target.value = "";
    }
  }

  function moveMedia(idx: number, delta: -1 | 1) {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= formMedia.length) return;
    const copy = [...formMedia];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    setFormMedia(copy);
  }

  function reorderMedia(fromIdx: number, toIdx: number) {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    const copy = [...formMedia];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setFormMedia(copy);
  }

  async function submitProduct(targetStatus: string) {
    setBusy(true);
    setError("");
    setNotice("");

    const combinedSpecs: Record<string, unknown> = { ...formSpecs };
    for (const row of additionalSpecs) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (k && v) combinedSpecs[k] = v;
    }

    const brandRow = brands.find((b) => b.id === formBrandId);
    const payload = {
      name: formName,
      brand_id: formBrandId || null,
      brand: brandRow?.name || formBrandText.trim() || null,
      mpn: formMpn.trim() || null,
      gtin: formGtin.trim() || null,
      slug: formSlug.trim() || null,
      reserved_code: reservedCode || null,
      seller_id: canManageAll ? formSellerId || null : null,
      primary_category_id: formPrimaryCatId,
      additional_category_ids: formAdditionalCatIds,
      key_features: formKeyFeatures.map((k) => k.trim()).filter(Boolean),
      description_html: formDescHtml,
      price_rupees: formPriceRupees.trim() ? Number(formPriceRupees) : null,
      mrp_rupees: formMrpRupees.trim() ? Number(formMrpRupees) : null,
      stock_qty: Number(formStockQty || 0),
      moq: Number(formMoq || 1),
      sku: formSku.trim() || null,
      specs: combinedSpecs,
      in_the_box: formInTheBox.trim() || null,
      warranty_period: formWarrantyPeriod.trim() || null,
      warranty_terms: formWarrantyTerms.trim() || null,
      return_policy: formReturnPolicy.trim() || null,
      delivery_info: formDeliveryInfo.trim() || null,
      generic_name: formGenericName.trim() || null,
      manufacturer_name: formManufacturerName.trim() || null,
      manufacturer_address: formManufacturerAddr.trim() || null,
      packer_importer_name: formPackerName.trim() || null,
      packer_importer_address: formPackerAddr.trim() || null,
      is_imported: formIsImported,
      country_of_origin: formCountryOrigin.trim() || null,
      net_quantity: formNetQuantity.trim() || null,
      consumer_care: formConsumerCare.trim() || null,
      mfg_month_year: formMfgDate.trim() || null,
      certifications: formCertifications.trim() || null,
      hsn_code: formHsn.trim() || null,
      gst_rate: formGstRate.trim() ? Number(formGstRate) : null,
      datasheet_key: formDatasheetKey || null,
      datasheet_name: formDatasheetName || null,
      source_links: formSourceLinks.map((s) => s.trim()).filter(Boolean),
      specs_verified: formSpecsVerified,
      meta_title: formMetaTitle.trim() || null,
      meta_description: formMetaDesc.trim() || null,
      status: targetStatus,
      media: formMedia.map((m, i) => ({
        key_400: m.key_400,
        key_800: m.key_800,
        key_1600: m.key_1600,
        alt_text: m.alt_text.trim() || `${formName.trim()} – image ${i + 1}`,
        width: m.width || null,
        height: m.height || null,
        is_placeholder: Boolean(m.is_placeholder),
      })),
    };

    try {
      const res = await fetch(
        editingId ? `/api/admin/products/${editingId}` : "/api/admin/products",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save product.");
      } else {
        try {
          localStorage.removeItem(`folio-desc-draft-${editingId || "new"}`);
        } catch {
          // ignore
        }
        setModalOpen(false);
        setNotice(
          targetStatus === "Pending review"
            ? `Submitted "${formName}" for review.`
            : targetStatus === "Live"
              ? `Published "${formName}" Live.`
              : `Saved "${formName}" (${targetStatus}).`,
        );
        await loadProducts(page);
      }
    } finally {
      setBusy(false);
    }
  }

  async function quickModerate(p: AdminProductRow, nextStatus: string, reason = "") {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/products/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          moderateOnly: true,
          status: nextStatus,
          rejection_reason: reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Moderation failed.");
      } else {
        setNotice(`"${p.name}" updated to ${nextStatus}.`);
        await loadProducts(page);
      }
    } finally {
      setBusy(false);
      setRejectTarget(null);
    }
  }

  async function handleBulkPublish() {
    if (!selectedIds.length) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/products/bulk-publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productIds: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Bulk publish failed.");
      } else {
        const pubCount = (data.publishedIds || []).length;
        const skipList = data.skipped || [];
        if (pubCount > 0) {
          setNotice(`Published ${pubCount} product(s) Live.`);
        }
        if (skipList.length > 0) {
          setError(
            `${skipList.length} skipped (checklist incomplete): ` +
              skipList
                .slice(0, 3)
                .map((s: { name: string; missingFields?: string[] }) => `${s.name} [${(s.missingFields || []).join(", ")}]`)
                .join("; "),
          );
        }
        await loadProducts(page);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete product.");
      } else {
        setNotice(`Removed "${deleteTarget.name}".`);
        await loadProducts(page);
      }
    } finally {
      setBusy(false);
      setDeleteTarget(null);
    }
  }

  function openSellerComplianceModal(targetSeller?: SellerRow | null) {
    const s = targetSeller || currentSellerRow || sellers[0];
    if (!s) {
      setError("No seller profile loaded.");
      return;
    }
    setEditSellerId(s.id);
    setScBusinessName(s.business_name || s.name || "");
    setScFullAddr(s.full_address || "");
    setScPhone(s.customer_care_phone || "");
    setScEmail(s.customer_care_email || "");
    setScWebsite(s.website || "");
    setScGstin(s.gstin || "");
    setScMsme(s.msme_number || "");
    setSellerModalOpen(true);
  }

  async function handleSaveSellerCompliance(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/sellers/${editSellerId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_name: scBusinessName,
          full_address: scFullAddr,
          customer_care_phone: scPhone,
          customer_care_email: scEmail,
          website: scWebsite || null,
          gstin: scGstin || null,
          msme_number: scMsme || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update seller profile.");
      } else {
        setSellers((prev) =>
          prev.map((row) => (row.id === editSellerId ? { ...row, ...data.seller } : row)),
        );
        setSellerModalOpen(false);
        setNotice("Seller legal compliance profile saved.");
      }
    } finally {
      setBusy(false);
    }
  }

  const canCreate = canManageAll || canManageOwn;
  const canEditAny = canManageAll || canManageOwn;
  const titleLen = formName.trim().length;

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>Products ({total})</h1>
          <p style={{ margin: "4px 0 0", color: "#5c574f", fontSize: 14 }}>
            10-image R2 gallery, Word-style rich text editor, grouped specs & India E-Commerce compliance.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {sellers.length > 0 ? (
            <button
              type="button"
              className="admin-btn"
              onClick={() => openSellerComplianceModal()}
            >
              <Building2 size={15} />
              <span>Seller Profile</span>
            </button>
          ) : null}
          {canApprove && selectedIds.length > 0 ? (
            <button
              type="button"
              className="admin-btn admin-btn-accent"
              onClick={handleBulkPublish}
              disabled={busy}
            >
              <CheckCircle2 size={15} />
              <span>Publish selected ({selectedIds.length})</span>
            </button>
          ) : null}
          {canCreate ? (
            <button
              type="button"
              className="admin-btn admin-btn-primary"
              onClick={resetFormForNew}
            >
              + Add product
            </button>
          ) : null}
        </div>
      </div>

      {error ? <div className="admin-banner-error">{error}</div> : null}
      {notice ? <div className="admin-banner-ok">{notice}</div> : null}

      <div className="admin-card" style={{ marginBottom: 14 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadProducts(1);
          }}
          style={{
            display: "grid",
            gridTemplateColumns:
              canManageAll && sellers.length > 0
                ? "2fr 1fr 1.2fr 1fr auto"
                : "2fr 1fr 1.3fr auto",
            gap: 10,
            alignItems: "center",
          }}
        >
          <input
            className="admin-input"
            placeholder="Search by title, brand, MPN, SKU, or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="admin-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              void loadProducts(1, e.target.value, search, categoryFilter, sellerFilter);
            }}
          >
            <option value="">All statuses</option>
            <option value="Needs review">Needs review</option>
            <option value="Draft">Draft</option>
            <option value="Live">Live</option>
            <option value="Rejected">Rejected</option>
            <option value="Archived">Archived</option>
          </select>
          <select
            className="admin-select"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              void loadProducts(1, statusFilter, search, e.target.value, sellerFilter);
            }}
          >
            <option value="">All categories</option>
            {leafCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.pathLabel}
              </option>
            ))}
          </select>
          {canManageAll && sellers.length > 0 ? (
            <select
              className="admin-select"
              value={sellerFilter}
              onChange={(e) => {
                setSellerFilter(e.target.value);
                void loadProducts(1, statusFilter, search, categoryFilter, e.target.value);
              }}
            >
              <option value="">All sellers</option>
              {sellers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : null}
          <button type="submit" className="admin-btn">
            Filter
          </button>
        </form>
      </div>

      <div className="admin-card" style={{ padding: 0 }}>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {canApprove ? (
                  <th style={{ width: 32 }}>
                    <input
                      type="checkbox"
                      aria-label="Select all on page"
                      checked={products.length > 0 && selectedIds.length === products.length}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? products.map((p) => p.id) : [])
                      }
                    />
                  </th>
                ) : null}
                <th>Product</th>
                <th>Category</th>
                <th>Price / Stock</th>
                <th>Status & Checklist</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  {canApprove ? (
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${p.name}`}
                        checked={selectedIds.includes(p.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                          )
                        }
                      />
                    </td>
                  ) : null}
                  <td>
                    <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      {p.cover_media?.url400 ? (
                        <img
                          src={p.cover_media.url400}
                          alt={p.name}
                          width={44}
                          height={44}
                          style={{ objectFit: "cover", borderRadius: 6, border: "1px solid #e5dfd5" }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 6,
                            background: "#f4f1ea",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 10,
                            color: "#777",
                          }}
                        >
                          No img
                        </div>
                      )}
                      <div>
                        <div style={{ fontWeight: 600 }}>{p.name}</div>
                        <div style={{ fontSize: 12, color: "#6e6a63" }}>
                          {p.brand || "No brand"}
                          {p.mpn ? ` · MPN: ${p.mpn}` : ""}
                          {" · "}
                          <code>{p.code}</code>
                          {p.seller_name ? ` · ${p.seller_name}` : ""}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>{p.category_name || "—"}</td>
                  <td>
                    <div>
                      <strong>{formatPaiseINR(p.price_paise)}</strong>
                      {p.mrp_paise && p.price_paise && p.mrp_paise > p.price_paise ? (
                        <span style={{ fontSize: 12, color: "#6e6a63", textDecoration: "line-through", marginLeft: 6 }}>
                          {formatPaiseINR(p.mrp_paise)}
                        </span>
                      ) : null}
                    </div>
                    <div style={{ fontSize: 12, color: "#6e6a63" }}>Stock: {p.stock_qty}</div>
                  </td>
                  <td>
                    <span className={statusBadgeClass(p.status)}>{p.status}</span>
                    {p.status !== "Live" && p.missing_checklist && p.missing_checklist.length > 0 ? (
                      <div style={{ fontSize: 11, color: "#92400e", marginTop: 4 }}>
                        Missing {p.missing_checklist.length} item(s): {p.missing_checklist.slice(0, 2).join(", ")}
                        {p.missing_checklist.length > 2 ? "…" : ""}
                      </div>
                    ) : null}
                    {p.status === "Rejected" && p.rejection_reason ? (
                      <div style={{ fontSize: 12, color: "#991b1b", marginTop: 4 }}>
                        Reason: {p.rejection_reason}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {canEditAny ? (
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm"
                          onClick={() => openEditProduct(p.id)}
                        >
                          Edit
                        </button>
                      ) : null}
                      {canApprove && p.status !== "Live" ? (
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm"
                          onClick={() => quickModerate(p, "Live")}
                        >
                          <CheckCircle2 size={13} />
                          <span>Approve</span>
                        </button>
                      ) : null}
                      {(canApprove || canManageAll) && p.status !== "Rejected" ? (
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm admin-btn-danger"
                          onClick={() => {
                            setRejectTarget(p);
                            setRejectReason("");
                          }}
                        >
                          <XCircle size={13} />
                          <span>Reject</span>
                        </button>
                      ) : null}
                      {canManageAll ? (
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm admin-btn-danger"
                          onClick={() => setDeleteTarget(p)}
                          aria-label={`Delete ${p.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
              {products.length === 0 ? (
                <tr>
                  <td colSpan={canApprove ? 6 : 5} style={{ color: "#6e6a63" }}>
                    No products matched your filters.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {total > 20 ? (
          <div style={{ display: "flex", justifyContent: "space-between", padding: 12 }}>
            <button
              type="button"
              className="admin-btn admin-btn-sm"
              disabled={page <= 1}
              onClick={() => loadProducts(page - 1)}
            >
              Previous
            </button>
            <span style={{ fontSize: 13 }}>Page {page}</span>
            <button
              type="button"
              className="admin-btn admin-btn-sm"
              disabled={page * 20 >= total}
              onClick={() => loadProducts(page + 1)}
            >
              Next
            </button>
          </div>
        ) : null}
      </div>

      {modalOpen ? (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <div className="admin-modal" style={{ maxWidth: 940 }}>
            <div className="admin-modal-head">
              <h2 style={{ margin: 0, fontSize: 18 }}>
                {editingId ? `Edit product (${editingCode})` : `Add product (${reservedCode})`}
              </h2>
              <button
                type="button"
                className="admin-btn admin-btn-sm"
                onClick={() => setModalOpen(false)}
              >
                Close
              </button>
            </div>

            <div className="admin-modal-body">
              {error ? <div className="admin-banner-error">{error}</div> : null}
              {formRejectionNote ? (
                <div className="admin-banner-error">
                  <strong>Rejected by moderator:</strong> {formRejectionNote}
                </div>
              ) : null}

              {/* Live Publish Checklist */}
              <div className="admin-checklist-box">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>
                    Publish Checklist ({formMissingChecklist.length === 0 ? "Ready to publish" : `${formMissingChecklist.length} item(s) missing`})
                  </strong>
                  {currentSellerRow ? (
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      onClick={() => openSellerComplianceModal(currentSellerRow)}
                    >
                      Edit seller legal details
                    </button>
                  ) : null}
                </div>
                {formMissingChecklist.length > 0 ? (
                  <p style={{ margin: "6px 0 0", fontSize: 12, color: "#92400e" }}>
                    Missing: {formMissingChecklist.join(" · ")}
                  </p>
                ) : (
                  <p style={{ margin: "6px 0 0", fontSize: 12, color: "#166534" }}>
                    All mandatory photos, specifications, seller profile & Indian legal disclosures are complete.
                  </p>
                )}
              </div>

              {/* 1. Primary Category & Additional Categories */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="admin-field">
                  <label>Primary category (leaf categories only)</label>
                  <input
                    className="admin-input"
                    placeholder="Search category path..."
                    value={primaryCatSearch}
                    onChange={(e) => setPrimaryCatSearch(e.target.value)}
                  />
                  <select
                    className="admin-select"
                    value={formPrimaryCatId}
                    onChange={(e) => setFormPrimaryCatId(e.target.value)}
                  >
                    {leafCategories
                      .filter((c) =>
                        c.pathLabel.toLowerCase().includes(primaryCatSearch.trim().toLowerCase()),
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.pathLabel}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="admin-field">
                  <label>Additional categories (optional)</label>
                  <input
                    className="admin-input"
                    placeholder="Search additional leaf categories..."
                    value={addCatSearch}
                    onChange={(e) => setAddCatSearch(e.target.value)}
                  />
                  <div
                    style={{
                      maxHeight: 86,
                      overflowY: "auto",
                      border: "1px solid var(--line, #d9d4cb)",
                      borderRadius: 7,
                      padding: 6,
                      display: "grid",
                      gap: 4,
                    }}
                  >
                    {leafCategories
                      .filter(
                        (c) =>
                          c.id !== formPrimaryCatId &&
                          c.pathLabel.toLowerCase().includes(addCatSearch.trim().toLowerCase()),
                      )
                      .slice(0, 60)
                      .map((c) => (
                        <label
                          key={c.id}
                          style={{ display: "flex", gap: 6, fontSize: 12, fontWeight: 500 }}
                        >
                          <input
                            type="checkbox"
                            checked={formAdditionalCatIds.includes(c.id)}
                            onChange={(e) =>
                              setFormAdditionalCatIds((prev) =>
                                e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                              )
                            }
                          />
                          <span>{c.pathLabel}</span>
                        </label>
                      ))}
                  </div>
                </div>
              </div>

              {/* 2. Brand, MPN, GTIN, SKU, Seller */}
              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr 1fr", gap: 10 }}>
                <div className="admin-field">
                  <label htmlFor="prod-brand-select">Brand</label>
                  <select
                    id="prod-brand-select"
                    className="admin-select"
                    value={formBrandId}
                    onChange={(e) => {
                      const b = brands.find((x) => x.id === e.target.value);
                      setFormBrandId(e.target.value);
                      setFormBrandText(b?.name || "");
                    }}
                  >
                    <option value="">Select brand...</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} {b.status === "Pending" ? "(Pending)" : ""}
                      </option>
                    ))}
                  </select>
                  <div style={{ display: "flex", gap: 4 }}>
                    <input
                      className="admin-input"
                      placeholder={canManageBrands ? "Or create new brand..." : "Suggest new brand..."}
                      value={newBrandName}
                      onChange={(e) => setNewBrandName(e.target.value)}
                      style={{ fontSize: 12, padding: "5px 8px" }}
                    />
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      onClick={handleSuggestOrCreateBrand}
                      disabled={busy || !newBrandName.trim()}
                    >
                      {canManageBrands ? "Add" : "Suggest"}
                    </button>
                  </div>
                </div>

                <div className="admin-field">
                  <label htmlFor="prod-mpn">Model Number (MPN)</label>
                  <input
                    id="prod-mpn"
                    className="admin-input"
                    value={formMpn}
                    onChange={(e) => setFormMpn(e.target.value)}
                    placeholder="e.g. INR18650-26E"
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="prod-gtin">GTIN / Barcode (opt)</label>
                  <input
                    id="prod-gtin"
                    className="admin-input"
                    value={formGtin}
                    onChange={(e) => setFormGtin(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="prod-sku">SKU</label>
                  <input
                    id="prod-sku"
                    className="admin-input"
                    value={formSku}
                    onChange={(e) => setFormSku(e.target.value)}
                  />
                </div>
              </div>

              {/* 3. Title + Template Generator + Character Counter + Slug */}
              <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: 12 }}>
                <div className="admin-field">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <label htmlFor="prod-name">Product Title</label>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      {selectedCategory?.title_template ? (
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm"
                          onClick={applyTitleTemplate}
                        >
                          <Sparkles size={12} />
                          <span>Fill from template</span>
                        </button>
                      ) : null}
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          color: titleLen >= 70 && titleLen <= 150 ? "#166534" : "#92400e",
                        }}
                      >
                        {titleLen} chars (aim 70–150)
                      </span>
                    </div>
                  </div>
                  <input
                    id="prod-name"
                    className="admin-input"
                    value={formName}
                    onChange={(e) => {
                      setFormName(e.target.value);
                      if (!editingId) {
                        setFormSlug(buildProductSlug({ brand: formBrandText, title: e.target.value }));
                      }
                    }}
                    required
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="prod-slug">URL slug {editingId ? "(301 created on change)" : ""}</label>
                  <input
                    id="prod-slug"
                    className="admin-input"
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value)}
                  />
                </div>
              </div>

              {/* 4. Pricing, MRP, Stock, MOQ, Seller */}
              <div style={{ display: "grid", gridTemplateColumns: canManageAll ? "1fr 1fr 0.8fr 0.8fr 1.2fr" : "1fr 1fr 0.8fr 0.8fr", gap: 10 }}>
                <div className="admin-field">
                  <label htmlFor="prod-price">Selling price (₹)</label>
                  <input
                    id="prod-price"
                    type="number"
                    min="0"
                    step="0.01"
                    className="admin-input"
                    value={formPriceRupees}
                    onChange={(e) => setFormPriceRupees(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="prod-mrp">MRP (₹, incl. taxes)</label>
                  <input
                    id="prod-mrp"
                    type="number"
                    min="0"
                    step="0.01"
                    className="admin-input"
                    value={formMrpRupees}
                    onChange={(e) => setFormMrpRupees(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="prod-stock">Stock qty</label>
                  <input
                    id="prod-stock"
                    type="number"
                    min="0"
                    className="admin-input"
                    value={formStockQty}
                    onChange={(e) => setFormStockQty(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="prod-moq">Min Order Qty</label>
                  <input
                    id="prod-moq"
                    type="number"
                    min="1"
                    className="admin-input"
                    value={formMoq}
                    onChange={(e) => setFormMoq(e.target.value)}
                  />
                </div>
                {canManageAll && sellers.length > 0 ? (
                  <div className="admin-field">
                    <label htmlFor="prod-seller">Seller</label>
                    <select
                      id="prod-seller"
                      className="admin-select"
                      value={formSellerId}
                      onChange={(e) => setFormSellerId(e.target.value)}
                    >
                      {sellers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>

              {priceHistory.length > 0 ? (
                <div style={{ fontSize: 12, color: "#5c574f" }}>
                  <strong>Recent price history:</strong>{" "}
                  {priceHistory
                    .slice(0, 4)
                    .map((h) => `${formatPaiseINR(h.price_paise)} (${new Date(h.recorded_at).toLocaleDateString()})`)
                    .join(" · ")}
                </div>
              ) : null}

              {/* 5. Images (Up to 10, drag/drop, progress bars, reorder, alt text, <1000px warning) */}
              <div
                className="admin-field"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.length) {
                    void handlePhotoFiles(e.dataTransfer.files);
                  }
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label>Product Images ({formMedia.length} / 10 — first is main image)</label>
                  <label className="admin-btn admin-btn-sm" style={{ cursor: "pointer" }}>
                    <Upload size={13} />
                    <span>Upload photos (multi-select)</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={formMedia.length >= 10}
                      style={{ display: "none" }}
                      onChange={(e) => {
                        if (e.target.files) void handlePhotoFiles(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>

                {uploadQueue.length > 0 ? (
                  <div style={{ display: "grid", gap: 6 }}>
                    {uploadQueue.map((u) => (
                      <div key={u.id} style={{ fontSize: 12 }}>
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <span>{u.name}</span>
                          <span>{u.error ? u.error : `${u.percent}%`}</span>
                        </div>
                        <div className="admin-progress">
                          <div style={{ width: `${u.percent}%`, background: u.error ? "#991b1b" : "#0d47a1" }} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", padding: 10, border: "1px dashed #c8c1b6", borderRadius: 8 }}>
                  {formMedia.length === 0 ? (
                    <span style={{ fontSize: 13, color: "#6e6a63" }}>
                      Drag and drop JPG, PNG, or WebP photos here (stored as 400w/800w/1600w WebP in R2).
                    </span>
                  ) : null}
                  {formMedia.map((m, idx) => {
                    const lowRes =
                      !m.is_placeholder &&
                      ((m.width && m.width < 1000) || (m.height && m.height < 1000));
                    return (
                      <div
                        key={`${m.key_400}-${idx}`}
                        draggable
                        onDragStart={() => setDragMediaIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragMediaIdx !== null) reorderMedia(dragMediaIdx, idx);
                          setDragMediaIdx(null);
                        }}
                        style={{
                          width: 148,
                          border: "1px solid var(--line, #d9d4cb)",
                          borderRadius: 8,
                          padding: 7,
                          background: "#fff",
                          display: "flex",
                          flexDirection: "column",
                          gap: 5,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, alignItems: "center" }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontWeight: 700 }}>
                            <GripVertical size={12} />
                            {idx === 0 ? "Main #1" : `#${idx + 1}`}
                          </span>
                          {m.width && m.height ? (
                            <span style={{ color: "#6e6a63" }}>{m.width}×{m.height}</span>
                          ) : null}
                        </div>
                        <img
                          src={m.url400}
                          alt={m.alt_text || ""}
                          style={{ width: "100%", height: 92, objectFit: "cover", borderRadius: 4 }}
                        />
                        {lowRes ? (
                          <div style={{ fontSize: 11, color: "#92400e", display: "flex", alignItems: "center", gap: 4 }}>
                            <AlertTriangle size={12} />
                            <span>&lt;1000px (blurry zoom)</span>
                          </div>
                        ) : null}
                        {m.is_placeholder ? (
                          <span className="admin-badge admin-badge-pending">Placeholder</span>
                        ) : null}
                        <input
                          className="admin-input"
                          style={{ fontSize: 11, padding: "4px 6px" }}
                          value={m.alt_text}
                          aria-label={`Alt text for image ${idx + 1}`}
                          onChange={(e) => {
                            const copy = [...formMedia];
                            copy[idx] = { ...m, alt_text: e.target.value };
                            setFormMedia(copy);
                          }}
                        />
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 4 }}>
                          <button
                            type="button"
                            className="admin-btn admin-btn-sm"
                            aria-label={`Move image ${idx + 1} left`}
                            disabled={idx === 0}
                            onClick={() => moveMedia(idx, -1)}
                          >
                            <ArrowLeft size={12} />
                          </button>
                          <button
                            type="button"
                            className="admin-btn admin-btn-sm"
                            aria-label={`Move image ${idx + 1} right`}
                            disabled={idx === formMedia.length - 1}
                            onClick={() => moveMedia(idx, 1)}
                          >
                            <ArrowRight size={12} />
                          </button>
                          <button
                            type="button"
                            className="admin-btn admin-btn-sm admin-btn-danger"
                            aria-label={`Delete image ${idx + 1}`}
                            onClick={() => setRemoveMediaIdx(idx)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 6. Key Features (3 to 7 bullet points) */}
              <div className="admin-field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label>Key features (3 to 7 concise bullets shown near top of product page)</label>
                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    disabled={formKeyFeatures.length >= 7}
                    onClick={() => setFormKeyFeatures((prev) => [...prev, ""])}
                  >
                    <Plus size={12} />
                    <span>Add bullet</span>
                  </button>
                </div>
                <div style={{ display: "grid", gap: 6 }}>
                  {formKeyFeatures.map((kf, idx) => (
                    <div key={idx} style={{ display: "flex", gap: 6 }}>
                      <input
                        className="admin-input"
                        placeholder={`Feature bullet ${idx + 1}`}
                        value={kf}
                        onChange={(e) => {
                          const copy = [...formKeyFeatures];
                          copy[idx] = e.target.value;
                          setFormKeyFeatures(copy);
                        }}
                      />
                      <button
                        type="button"
                        className="admin-btn admin-btn-sm admin-btn-danger"
                        onClick={() =>
                          setFormKeyFeatures((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* 7. Rich Text Description */}
              <div className="admin-field">
                <label>Product description (Word/Docs paste cleans formatting safely)</label>
                <RichTextEditor
                  value={formDescHtml}
                  onChange={setFormDescHtml}
                  autosaveKey={`folio-desc-draft-${editingId || "new"}`}
                  productCode={reservedCode || editingCode || "draft"}
                  productSlug={formSlug || "product"}
                />
              </div>

              {/* 8. Category Specifications grouped + Additional specifications */}
              <div className="admin-field">
                <label>Specifications (inherited from category filters)</label>
                {(["General", "Electrical", "Physical", "Certifications"] as const).map((groupName) => {
                  const groupDefs = groupedCategoryFilters[groupName] || [];
                  if (!groupDefs.length) return null;
                  return (
                    <div key={groupName} style={{ marginBottom: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "#5c574f", marginBottom: 4 }}>
                        {groupName}
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                        {groupDefs.map((flt) => {
                          const cur = formSpecs[flt.name];
                          return (
                            <div key={flt.name} className="admin-field">
                              <label style={{ fontSize: 12 }}>
                                {flt.name}
                                {flt.unit ? ` (${flt.unit})` : ""}
                                {flt.key_spec ? " ★ Key spec" : ""}
                              </label>
                              {flt.type === "dropdown" ? (
                                <select
                                  className="admin-select"
                                  value={typeof cur === "string" ? cur : ""}
                                  onChange={(e) =>
                                    setFormSpecs((prev) => ({ ...prev, [flt.name]: e.target.value }))
                                  }
                                >
                                  <option value="">Select...</option>
                                  {(flt.options || []).map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : flt.type === "multi_select" ? (
                                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                  {(flt.options || []).map((opt) => {
                                    const arr = Array.isArray(cur) ? cur : [];
                                    return (
                                      <label
                                        key={opt}
                                        style={{ display: "inline-flex", gap: 4, fontSize: 12, fontWeight: 500 }}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={arr.includes(opt)}
                                          onChange={(e) => {
                                            const next = e.target.checked
                                              ? [...arr, opt]
                                              : arr.filter((x) => x !== opt);
                                            setFormSpecs((prev) => ({ ...prev, [flt.name]: next }));
                                          }}
                                        />
                                        <span>{opt}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              ) : flt.type === "boolean" ? (
                                <label style={{ display: "inline-flex", gap: 6, fontSize: 12 }}>
                                  <input
                                    type="checkbox"
                                    checked={Boolean(cur)}
                                    onChange={(e) =>
                                      setFormSpecs((prev) => ({ ...prev, [flt.name]: e.target.checked }))
                                    }
                                  />
                                  <span>Yes</span>
                                </label>
                              ) : (
                                <input
                                  type={flt.type === "number" ? "number" : "text"}
                                  step="any"
                                  className="admin-input"
                                  value={cur === undefined || cur === null ? "" : String(cur)}
                                  onChange={(e) =>
                                    setFormSpecs((prev) => ({ ...prev, [flt.name]: e.target.value }))
                                  }
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>Additional specifications</span>
                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    onClick={() => setAdditionalSpecs((prev) => [...prev, { key: "", value: "" }])}
                  >
                    + Add row
                  </button>
                </div>
                {additionalSpecs.map((row, idx) => (
                  <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr auto", gap: 6 }}>
                    <input
                      className="admin-input"
                      placeholder="Spec name (e.g. Cycle life)"
                      value={row.key}
                      onChange={(e) => {
                        const copy = [...additionalSpecs];
                        copy[idx] = { ...row, key: e.target.value };
                        setAdditionalSpecs(copy);
                      }}
                    />
                    <input
                      className="admin-input"
                      placeholder="Spec value (e.g. 2000 cycles @ 80% DOD)"
                      value={row.value}
                      onChange={(e) => {
                        const copy = [...additionalSpecs];
                        copy[idx] = { ...row, value: e.target.value };
                        setAdditionalSpecs(copy);
                      }}
                    />
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-danger"
                      onClick={() => setAdditionalSpecs((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              {/* 9. Box, Warranty, Returns, Delivery & PDF Datasheet */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="admin-field">
                  <label htmlFor="prod-box">What&apos;s in the box</label>
                  <input
                    id="prod-box"
                    className="admin-input"
                    value={formInTheBox}
                    onChange={(e) => setFormInTheBox(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="prod-warranty-period">Warranty period</label>
                  <input
                    id="prod-warranty-period"
                    className="admin-input"
                    value={formWarrantyPeriod}
                    onChange={(e) => setFormWarrantyPeriod(e.target.value)}
                    placeholder="e.g. 1 year manufacturer warranty"
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="prod-warranty-terms">Warranty terms</label>
                  <input
                    id="prod-warranty-terms"
                    className="admin-input"
                    value={formWarrantyTerms}
                    onChange={(e) => setFormWarrantyTerms(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="prod-return-policy">Returns, refunds & exchange policy</label>
                  <input
                    id="prod-return-policy"
                    className="admin-input"
                    value={formReturnPolicy}
                    onChange={(e) => setFormReturnPolicy(e.target.value)}
                    placeholder="e.g. 7-day replacement for manufacturing defects"
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="prod-delivery-info">Delivery information</label>
                  <input
                    id="prod-delivery-info"
                    className="admin-input"
                    value={formDeliveryInfo}
                    onChange={(e) => setFormDeliveryInfo(e.target.value)}
                    placeholder="e.g. Ships within 2 business days"
                  />
                </div>
                <div className="admin-field">
                  <label>Datasheet PDF (optional, up to 10 MB)</label>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <label className="admin-btn admin-btn-sm" style={{ cursor: "pointer" }}>
                      <FileText size={13} />
                      <span>Upload PDF</span>
                      <input
                        type="file"
                        accept="application/pdf"
                        style={{ display: "none" }}
                        onChange={handleDatasheetUpload}
                      />
                    </label>
                    {formDatasheetKey ? (
                      <>
                        <a href={formDatasheetUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12 }}>
                          {formDatasheetName || "Datasheet PDF"}
                        </a>
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm admin-btn-danger"
                          onClick={() => {
                            setFormDatasheetKey("");
                            setFormDatasheetUrl("");
                            setFormDatasheetName("");
                          }}
                        >
                          Remove
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* 10. Indian Legal Metrology & E-Commerce Compliance */}
              <div className="admin-card" style={{ padding: 12, background: "#faf8f4" }}>
                <h3 style={{ margin: "0 0 10px", fontSize: 14 }}>
                  Legal & Compliance Details (India Consumer Protection Rules)
                </h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                  <div className="admin-field">
                    <label htmlFor="prod-generic">Generic name</label>
                    <input
                      id="prod-generic"
                      className="admin-input"
                      value={formGenericName}
                      onChange={(e) => setFormGenericName(e.target.value)}
                      placeholder="e.g. Lithium-ion cylindrical cell"
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="prod-origin">Country of origin (full name) *</label>
                    <input
                      id="prod-origin"
                      className="admin-input"
                      value={formCountryOrigin}
                      onChange={(e) => setFormCountryOrigin(e.target.value)}
                      placeholder="e.g. India, South Korea, China"
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="prod-netqty">Net quantity *</label>
                    <input
                      id="prod-netqty"
                      className="admin-input"
                      value={formNetQuantity}
                      onChange={(e) => setFormNetQuantity(e.target.value)}
                      placeholder="e.g. 1 piece or Pack of 10"
                    />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 8 }}>
                  <div className="admin-field">
                    <label htmlFor="prod-mfg-name">Manufacturer name *</label>
                    <input
                      id="prod-mfg-name"
                      className="admin-input"
                      value={formManufacturerName}
                      onChange={(e) => setFormManufacturerName(e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="prod-mfg-addr">Manufacturer address *</label>
                    <input
                      id="prod-mfg-addr"
                      className="admin-input"
                      value={formManufacturerAddr}
                      onChange={(e) => setFormManufacturerAddr(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ marginTop: 8 }}>
                  <label style={{ display: "inline-flex", gap: 8, fontSize: 13, fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={formIsImported}
                      onChange={(e) => setFormIsImported(e.target.checked)}
                    />
                    <span>Product is imported (requires Packer / Importer details)</span>
                  </label>
                </div>

                {formIsImported ? (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 8 }}>
                    <div className="admin-field">
                      <label htmlFor="prod-imp-name">Packer / Importer name *</label>
                      <input
                        id="prod-imp-name"
                        className="admin-input"
                        value={formPackerName}
                        onChange={(e) => setFormPackerName(e.target.value)}
                      />
                    </div>
                    <div className="admin-field">
                      <label htmlFor="prod-imp-addr">Packer / Importer address *</label>
                      <input
                        id="prod-imp-addr"
                        className="admin-input"
                        value={formPackerAddr}
                        onChange={(e) => setFormPackerAddr(e.target.value)}
                      />
                    </div>
                  </div>
                ) : null}

                <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr 0.7fr 0.7fr", gap: 10, marginTop: 8 }}>
                  <div className="admin-field">
                    <label htmlFor="prod-care">Consumer care details</label>
                    <input
                      id="prod-care"
                      className="admin-input"
                      value={formConsumerCare}
                      onChange={(e) => setFormConsumerCare(e.target.value)}
                      placeholder="Phone, email or address"
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="prod-mfgdate">Mfg month &amp; year</label>
                    <input
                      id="prod-mfgdate"
                      className="admin-input"
                      value={formMfgDate}
                      onChange={(e) => setFormMfgDate(e.target.value)}
                      placeholder="MM/YYYY"
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="prod-certs">Certifications (BIS/AIS)</label>
                    <input
                      id="prod-certs"
                      className="admin-input"
                      value={formCertifications}
                      onChange={(e) => setFormCertifications(e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="prod-hsn">HSN code</label>
                    <input
                      id="prod-hsn"
                      className="admin-input"
                      value={formHsn}
                      onChange={(e) => setFormHsn(e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="prod-gst">GST %</label>
                    <input
                      id="prod-gst"
                      type="number"
                      min="0"
                      max="28"
                      step="0.5"
                      className="admin-input"
                      value={formGstRate}
                      onChange={(e) => setFormGstRate(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* 11. Admin-Only Verification Sources & SEO */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="admin-field">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <label>Official specification sources (admin only — never shown publicly)</label>
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      onClick={() => setFormSourceLinks((prev) => [...prev, ""])}
                    >
                      + Source URL
                    </button>
                  </div>
                  {formSourceLinks.map((src, idx) => (
                    <div key={idx} style={{ display: "flex", gap: 6 }}>
                      <input
                        className="admin-input"
                        placeholder="https://manufacturer.com/datasheet..."
                        value={src}
                        onChange={(e) => {
                          const copy = [...formSourceLinks];
                          copy[idx] = e.target.value;
                          setFormSourceLinks(copy);
                        }}
                      />
                      <button
                        type="button"
                        className="admin-btn admin-btn-sm admin-btn-danger"
                        onClick={() =>
                          setFormSourceLinks((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <label style={{ display: "inline-flex", gap: 8, fontSize: 13, fontWeight: 600, marginTop: 4 }}>
                    <input
                      type="checkbox"
                      checked={formSpecsVerified}
                      onChange={(e) => setFormSpecsVerified(e.target.checked)}
                    />
                    <span>Specs verified against official datasheet *</span>
                  </label>
                  {verifiedInfo ? (
                    <span style={{ fontSize: 12, color: "#166534" }}>{verifiedInfo}</span>
                  ) : null}
                </div>

                <div className="admin-field">
                  <label htmlFor="prod-meta-title">SEO Meta Title (default: {formName || "{title}"} – Price in India | {siteName})</label>
                  <input
                    id="prod-meta-title"
                    className="admin-input"
                    value={formMetaTitle}
                    onChange={(e) => setFormMetaTitle(e.target.value)}
                  />
                  <label htmlFor="prod-meta-desc">SEO Meta Description (default built from key features)</label>
                  <textarea
                    id="prod-meta-desc"
                    className="admin-textarea"
                    rows={2}
                    value={formMetaDesc}
                    onChange={(e) => setFormMetaDesc(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="admin-modal-foot">
              <button
                type="button"
                className="admin-btn"
                onClick={() => setModalOpen(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn"
                onClick={() => submitProduct("Draft")}
                disabled={busy}
              >
                Save Draft
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-primary"
                onClick={() => submitProduct("Pending review")}
                disabled={busy}
              >
                Submit for Review
              </button>
              {canApprove ? (
                <button
                  type="button"
                  className="admin-btn admin-btn-accent"
                  onClick={() => submitProduct("Live")}
                  disabled={busy}
                >
                  Save Live
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {sellerModalOpen ? (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true" style={{ zIndex: 95 }}>
          <form className="admin-modal" style={{ maxWidth: 560 }} onSubmit={handleSaveSellerCompliance}>
            <div className="admin-modal-head">
              <h2 style={{ margin: 0, fontSize: 18 }}>Seller Legal Compliance Profile (2026 Rules)</h2>
              <button type="button" className="admin-btn admin-btn-sm" onClick={() => setSellerModalOpen(false)}>
                Close
              </button>
            </div>
            <div className="admin-modal-body">
              {canManageAll && sellers.length > 1 ? (
                <div className="admin-field">
                  <label htmlFor="sc-seller">Seller</label>
                  <select
                    id="sc-seller"
                    className="admin-select"
                    value={editSellerId}
                    onChange={(e) => {
                      const s = sellers.find((x) => x.id === e.target.value);
                      if (s) openSellerComplianceModal(s);
                    }}
                  >
                    {sellers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <div className="admin-field">
                <label htmlFor="sc-biz">Registered Business Name *</label>
                <input
                  id="sc-biz"
                  className="admin-input"
                  value={scBusinessName}
                  onChange={(e) => setScBusinessName(e.target.value)}
                  required
                />
              </div>
              <div className="admin-field">
                <label htmlFor="sc-addr">Full Address *</label>
                <textarea
                  id="sc-addr"
                  className="admin-textarea"
                  rows={2}
                  value={scFullAddr}
                  onChange={(e) => setScFullAddr(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="admin-field">
                  <label htmlFor="sc-phone">Customer care phone *</label>
                  <input
                    id="sc-phone"
                    className="admin-input"
                    value={scPhone}
                    onChange={(e) => setScPhone(e.target.value)}
                    required
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="sc-email">Customer care email *</label>
                  <input
                    id="sc-email"
                    type="email"
                    className="admin-input"
                    value={scEmail}
                    onChange={(e) => setScEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="admin-field">
                <label htmlFor="sc-web">Website (optional)</label>
                <input
                  id="sc-web"
                  className="admin-input"
                  value={scWebsite}
                  onChange={(e) => setScWebsite(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="admin-field">
                  <label htmlFor="sc-gstin">GSTIN (or MSME below) *</label>
                  <input
                    id="sc-gstin"
                    className="admin-input"
                    value={scGstin}
                    onChange={(e) => setScGstin(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="sc-msme">MSME Registration No.</label>
                  <input
                    id="sc-msme"
                    className="admin-input"
                    value={scMsme}
                    onChange={(e) => setScMsme(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="admin-modal-foot">
              <button type="button" className="admin-btn" onClick={() => setSellerModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="admin-btn admin-btn-primary" disabled={busy}>
                {busy ? "Saving..." : "Save compliance profile"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {rejectTarget ? (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <form
            className="admin-modal"
            style={{ maxWidth: 460 }}
            onSubmit={(e) => {
              e.preventDefault();
              void quickModerate(rejectTarget, "Rejected", rejectReason);
            }}
          >
            <div className="admin-modal-head">
              <h2 style={{ margin: 0, fontSize: 17 }}>Reject &ldquo;{rejectTarget.name}&rdquo;</h2>
              <button
                type="button"
                className="admin-btn admin-btn-sm"
                onClick={() => setRejectTarget(null)}
              >
                Close
              </button>
            </div>
            <div className="admin-modal-body">
              <div className="admin-field">
                <label htmlFor="reject-reason">Rejection reason (shown to seller)</label>
                <textarea
                  id="reject-reason"
                  className="admin-textarea"
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="admin-modal-foot">
              <button type="button" className="admin-btn" onClick={() => setRejectTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="admin-btn admin-btn-danger" disabled={busy}>
                Confirm rejection
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <ConfirmDialog
        open={removeMediaIdx !== null}
        title="Remove product image?"
        message="This will remove the image from the product gallery (any R2 objects not referenced elsewhere will be deleted when you save)."
        confirmLabel="Remove image"
        danger
        onCancel={() => setRemoveMediaIdx(null)}
        onConfirm={() => {
          if (removeMediaIdx !== null) {
            setFormMedia((prev) => prev.filter((_, i) => i !== removeMediaIdx));
          }
          setRemoveMediaIdx(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete product "${deleteTarget?.name || ""}"?`}
        message="If the product has existing order history it will be archived cleanly; otherwise it will be permanently deleted along with any R2 media."
        confirmLabel="Delete product"
        danger
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
