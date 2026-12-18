export type FieldKind = "text" | "number" | "date" | "select" | "textarea" | "preview";

export interface Field {
  key: string;
  labelKey: string;
  kind: FieldKind;
  required?: boolean;
  options?: Array<{ value: string; labelKey: string }>;
  reference?: { table: string; labelColumn: string };
  /** Only show reference options whose role (type/category) is in this list. */
  filterRoles?: string[];
  /** Only rendered/validated when the referenced form field has this value. */
  visibleWhen?: { key: string; value: string };
  /** Value used when a new record is opened. */
  defaultValue?: string;
}

export interface Column {
  key: string;
  labelKey: string;
  format?: "date" | "currency" | "number" | "status" | "age" | "payment" | "remaining";
}

export interface Resource {
  table: string;
  fields: Field[];
  columns: Column[];
  readOnly?: boolean;
  sort?: string;
}

const field = (
  key: string,
  labelKey: string,
  kind: FieldKind = "text",
  extra: Partial<Field> = {},
): Field => ({ key, labelKey, kind, ...extra });

const col = (key: string, labelKey: string, format?: Column["format"]): Column => ({
  key,
  labelKey,
  format,
});

const options = (...values: string[]) =>
  values.map((value) => ({ value, labelKey: `options.${value}` }));

const ref = (table: string, labelColumn = "name") => ({ table, labelColumn });

export const resources: Record<string, Resource> = {
  commodities: {
    table: "commodities",
    sort: "name",
    fields: [
      field("name", "fields.name", "text", { required: true }),
      field("code", "fields.code"),
      field("description", "fields.description", "textarea"),
    ],
    columns: [col("code", "fields.code"), col("name", "fields.name"), col("description", "fields.description")],
  },
  cages: {
    table: "cages",
    sort: "name",
    fields: [
      field("name", "fields.name", "text", { required: true }),
      field("code", "fields.code"),
      field("commodity_id", "fields.commodity", "select", { reference: ref("commodities") }),
      field("capacity", "fields.capacity", "number"),
      field("location", "fields.location"),
      field("effective_area_m2", "fields.effectiveArea", "number"),
      field("housing_system", "fields.housingSystem"),
    ],
    columns: [
      col("code", "fields.code"),
      col("name", "fields.name"),
      col("commodity_id", "fields.commodity", "status"),
      col("capacity", "fields.capacity", "number"),
      col("location", "fields.location"),
    ],
  },
  batches: {
    table: "batches",
    sort: "start_date",
    fields: [
      field("code", "fields.code", "text", { required: true }),
      field("commodity_id", "fields.commodity", "select", { reference: ref("commodities") }),
      field("cage_id", "fields.cage", "select", { reference: ref("cages") }),
      field("initial_population", "fields.initialPopulation", "number", { required: true }),
      field("start_date", "fields.startDate", "date", { required: true }),
      field("status", "fields.status", "select", { options: options("active", "harvested") }),
      field("end_date", "fields.endDate", "date", {
        required: true,
        visibleWhen: { key: "status", value: "harvested" },
      }),
      field("supplier_id", "fields.supplier", "select", {
        reference: ref("partners"),
        filterRoles: ["supplier", "both"],
      }),
      field("strain_id", "fields.strain", "select", { reference: ref("strains") }),
      field("sex", "fields.sex"),
      field("birds_received", "fields.birdsReceived", "number"),
      field("doa_qty", "fields.doaQty", "number"),
      field("birds_placed", "fields.birdsPlaced", "number"),
      field("effective_area_m2", "fields.effectiveArea", "number"),
      field("housing_system", "fields.housingSystem"),
      field("target_age_days", "fields.targetAge", "number"),
      field("source_doc", "fields.sourceDoc"),
    ],
    columns: [
      col("code", "fields.code"),
      col("commodity_id", "fields.commodity", "status"),
      col("cage_id", "fields.cage", "status"),
      col("initial_population", "fields.initialPopulation", "number"),
      col("current_population", "fields.currentPopulation", "number"),
      col("start_date", "fields.startDate", "date"),
      col("end_date", "fields.endDate", "date"),
      col("age", "fields.ageDays", "age"),
      col("status", "fields.status", "status"),
    ],
  },
  partners: {
    table: "partners",
    sort: "name",
    fields: [
      field("name", "fields.name", "text", { required: true }),
      field("type", "fields.type", "select", { options: options("supplier", "buyer", "both") }),
      field("phone", "fields.phone"),
      field("address", "fields.address", "textarea"),
    ],
    columns: [
      col("name", "fields.name"),
      col("type", "fields.type", "status"),
      col("phone", "fields.phone"),
      col("address", "fields.address"),
    ],
  },
  maintenance: {
    table: "maintenance",
    fields: [
      field("cage_id", "fields.cage", "select", { reference: ref("cages") }),
      field("date", "fields.date", "date", { required: true }),
      field("activity", "fields.activity", "text", { required: true }),
      field("cost", "fields.cost", "number"),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("cage_id", "fields.cage", "status"),
      col("activity", "fields.activity"),
      col("cost", "fields.cost", "currency"),
    ],
  },
  daily_inputs: {
    table: "daily_inputs",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("temperature", "fields.temperature", "number"),
      field("humidity", "fields.humidity", "number"),
      field("mortality", "fields.mortality", "number"),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("temperature", "fields.temperature", "number"),
      col("humidity", "fields.humidity", "number"),
      col("mortality", "fields.mortality", "number"),
    ],
  },
  feed_consumption: {
    table: "feed_consumption",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("quantity_kg", "fields.quantityKg", "number", { required: true }),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("quantity_kg", "fields.quantityKg", "number"),
    ],
  },
  weighings: {
    table: "weighings",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("sample_count", "fields.sampleCount", "number"),
      field("average_weight_kg", "fields.averageWeightKg", "number"),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("sample_count", "fields.sampleCount", "number"),
      col("average_weight_kg", "fields.averageWeightKg", "number"),
    ],
  },
  death_losses: {
    table: "death_losses",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("quantity", "fields.quantity", "number"),
      field("cause", "fields.cause"),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("quantity", "fields.quantity", "number"),
      col("cause", "fields.cause"),
    ],
  },
  harvest_sales: {
    table: "harvest_sales",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("quantity", "fields.quantityKg", "number"),
      field("price_per_kg", "fields.pricePerKg", "number"),
      field("buyer_id", "fields.buyer", "select", {
        reference: ref("partners"),
        filterRoles: ["buyer", "both"],
      }),
      field("payment_term", "fields.paymentTerm", "select", { options: options("cash", "tempo"), required: true }),
      field("due_date", "fields.dueDate", "date"),
      field("paid_amount", "fields.paidAmount", "number"),
      field("payment_status", "fields.paymentStatus", "select", { options: options("unpaid", "partial", "paid") }),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("quantity", "fields.quantityKg", "number"),
      col("price_per_kg", "fields.pricePerKg", "currency"),
      col("buyer_id", "fields.buyer", "status"),
      col("payment_term", "fields.paymentTerm", "status"),
      col("payment_status", "fields.paymentStatus", "status"),
    ],
  },
  vaccination_schedules: {
    table: "vaccination_schedules",
    fields: [
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("item_id", "fields.item", "select", {
        reference: ref("inventory_items"),
        filterRoles: ["medicine", "vaccine", "vitamin"],
      }),
      field("vaccine_name", "fields.vaccineName", "text", { required: true }),
      field("quantity", "fields.quantity", "number"),
      field("scheduled_date", "fields.scheduledDate", "date", { required: true }),
      field("status", "fields.status", "select", { options: options("pending", "done") }),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("batch_id", "fields.batch", "status"),
      col("vaccine_name", "fields.vaccineName"),
      col("quantity", "fields.quantity", "number"),
      col("scheduled_date", "fields.scheduledDate", "date"),
      col("status", "fields.status", "status"),
    ],
  },
  medicine_admin: {
    table: "medicine_admin",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("item_id", "fields.item", "select", {
        reference: ref("inventory_items"),
        filterRoles: ["medicine", "vaccine", "vitamin"],
      }),
      field("medicine_name", "fields.medicineName", "text", { required: true }),
      field("quantity", "fields.quantity", "number"),
      field("dosage", "fields.dosage"),
      field("purpose", "fields.purpose"),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("medicine_name", "fields.medicineName"),
      col("quantity", "fields.quantity", "number"),
      col("dosage", "fields.dosage"),
      col("purpose", "fields.purpose"),
    ],
  },
  health_history: {
    table: "health_history",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("condition", "fields.condition", "text", { required: true }),
      field("diagnosis", "fields.diagnosis"),
      field("treatment", "fields.treatment"),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("condition", "fields.condition"),
      col("diagnosis", "fields.diagnosis"),
      col("treatment", "fields.treatment"),
    ],
  },
  disease_monitoring: {
    table: "disease_monitoring",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("symptoms", "fields.symptoms"),
      field("suspected_disease", "fields.suspectedDisease"),
      field("affected_count", "fields.affectedCount", "number"),
      field("status", "fields.status", "select", {
        options: options("monitoring", "treatment", "recovered"),
      }),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("suspected_disease", "fields.suspectedDisease"),
      col("affected_count", "fields.affectedCount", "number"),
      col("status", "fields.status", "status"),
    ],
  },
  inventory_items: {
    table: "inventory_items",
    sort: "name",
    fields: [
      field("name", "fields.name", "text", { required: true }),
      field("category", "fields.category", "select", {
        options: options("feed", "medicine", "vaccine", "vitamin"),
      }),
      field("unit", "fields.unit", "select", { options: options("PCS", "SAK", "KG") }),
      field("quantity", "fields.quantity", "number"),
      field("min_quantity", "fields.minQuantity", "number"),
      field("unit_cost", "fields.unitCost", "number"),
    ],
    columns: [
      col("name", "fields.name"),
      col("category", "fields.category", "status"),
      col("quantity", "fields.quantity", "number"),
      col("unit", "fields.unit"),
      col("min_quantity", "fields.minQuantity", "number"),
      col("unit_cost", "fields.unitCost", "currency"),
    ],
  },
  goods_movements: {
    table: "goods_movements",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("item_id", "fields.item", "select", { reference: ref("inventory_items") }),
      field("type", "fields.type", "select", { options: options("in", "out") }),
      field("quantity", "fields.quantity", "number", { required: true }),
      field("partner_id", "fields.partner", "select", { reference: ref("partners") }),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("item_id", "fields.item", "status"),
      col("type", "fields.type", "status"),
      col("quantity", "fields.quantity", "number"),
      col("partner_id", "fields.partner", "status"),
    ],
  },
  wallets: {
    table: "wallets",
    sort: "name",
    fields: [
      field("name", "fields.name", "text", { required: true }),
      field("type", "fields.walletType", "select", {
        options: options("cash", "bank", "ewallet"),
        required: true,
      }),
      field("opening_balance", "fields.openingBalance", "number"),
    ],
    columns: [
      col("name", "fields.name"),
      col("type", "fields.walletType", "status"),
      col("opening_balance", "fields.openingBalance", "currency"),
    ],
  },
  feed_purchases: {
    table: "feed_purchases",
    sort: "date",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("supplier_id", "fields.supplier", "select", {
        reference: ref("partners"),
        filterRoles: ["supplier", "both"],
      }),
      field("invoice_no", "fields.invoiceNo"),
      field("item_id", "fields.item", "select", {
        reference: ref("inventory_items"),
        filterRoles: ["feed"],
        required: true,
      }),
      field("quantity", "fields.quantity", "number", { required: true }),
      field("unit", "fields.unit", "select", {
        options: options("PCS", "SAK", "KG"),
        defaultValue: "SAK",
      }),
      field("unit_price", "fields.unitPrice", "number", { required: true }),
      field("purchase_total_preview", "fields.purchaseTotal", "preview"),
      field("payment_term", "fields.paymentTerm", "select", {
        options: options("cash", "tempo"),
        required: true,
        defaultValue: "cash",
      }),
      field("tempo_days", "fields.tempoDays", "number", {
        visibleWhen: { key: "payment_term", value: "tempo" },
        defaultValue: "14",
      }),
      field("wallet_id", "fields.wallet", "select", { reference: ref("wallets") }),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("supplier_id", "fields.supplier", "status"),
      col("item_id", "fields.item", "status"),
      col("quantity", "fields.quantity", "number"),
      col("total", "fields.purchaseTotal", "currency"),
      col("payment_term", "fields.paymentTerm", "status"),
      col("due_date", "fields.dueDate", "date"),
      col("payment_status", "fields.paymentStatus", "payment"),
      col("remaining", "fields.remaining", "remaining"),
    ],
  },
  feed_payments: {
    table: "feed_payments",
    sort: "date",
    fields: [
      field("purchase_id", "fields.purchaseTotal", "select", {
        reference: ref("feed_purchases", "invoice_no"),
        required: true,
      }),
      field("date", "fields.date", "date", { required: true }),
      field("amount", "fields.paymentAmount", "number", { required: true }),
      field("wallet_id", "fields.wallet", "select", { reference: ref("wallets") }),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("amount", "fields.paymentAmount", "currency"),
      col("wallet_id", "fields.wallet", "status"),
    ],
  },
  stock_history: {
    table: "stock_history",
    readOnly: true,
    fields: [],
    columns: [
      col("date", "fields.date", "date"),
      col("item_id", "fields.item", "status"),
      col("change_qty", "fields.changeQty", "number"),
      col("balance", "fields.balance", "number"),
      col("reference", "fields.reference"),
    ],
  },
  incomes: {
    table: "incomes",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("category", "fields.category", "select", { options: options("sales", "other") }),
      field("description", "fields.description"),
      field("amount", "fields.amount", "number", { required: true }),
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("partner_id", "fields.partner", "select", { reference: ref("partners") }),
      field("wallet_id", "fields.wallet", "select", { reference: ref("wallets") }),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("category", "fields.category", "status"),
      col("description", "fields.description"),
      col("amount", "fields.amount", "currency"),
      col("batch_id", "fields.batch", "status"),
    ],
  },
  expenses: {
    table: "expenses",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("category", "fields.category", "select", {
        options: options("feed", "medicine", "vaccine", "vitamin", "labor", "other"),
      }),
      field("description", "fields.description"),
      field("amount", "fields.amount", "number", { required: true }),
      field("partner_id", "fields.partner", "select", { reference: ref("partners") }),
      field("wallet_id", "fields.wallet", "select", { reference: ref("wallets") }),
      field("payment_term", "fields.paymentTerm", "select", { options: options("cash", "tempo"), required: true }),
      field("due_date", "fields.dueDate", "date"),
      field("paid_amount", "fields.paidAmount", "number"),
      field("payment_status", "fields.paymentStatus", "select", { options: options("unpaid", "partial", "paid") }),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("category", "fields.category", "status"),
      col("description", "fields.description"),
      col("amount", "fields.amount", "currency"),
      col("partner_id", "fields.partner", "status"),
      col("payment_term", "fields.paymentTerm", "status"),
      col("payment_status", "fields.paymentStatus", "status"),
    ],
  },
  batch_costs: {
    table: "batch_costs",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("category", "fields.category", "select", {
        options: options("feed", "medicine", "labor", "other"),
      }),
      field("description", "fields.description"),
      field("amount", "fields.amount", "number", { required: true }),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("category", "fields.category", "status"),
      col("description", "fields.description"),
      col("amount", "fields.amount", "currency"),
    ],
  },
  strains: {
    table: "strains",
    sort: "name",
    fields: [
      field("name", "fields.name", "text", { required: true }),
      field("supplier", "fields.supplier"),
      field("sex", "fields.sex"),
      field("source_name", "fields.sourceName"),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("name", "fields.name"),
      col("supplier", "fields.supplier"),
      col("sex", "fields.sex"),
      col("source_name", "fields.sourceName"),
    ],
  },
  benchmark_profiles: {
    table: "benchmark_profiles",
    fields: [
      field("strain_id", "fields.strain", "select", { reference: ref("strains") }),
      field("commodity", "fields.commodity", "select", { options: options("broiler", "pejantan", "layer") }),
      field("metric", "fields.metric"),
      field("target_value", "fields.targetValue", "number"),
      field("unit", "fields.unit"),
      field("age_from", "fields.ageFrom", "number"),
      field("age_to", "fields.ageTo", "number"),
      field("sex", "fields.sex"),
      field("housing_system", "fields.housingSystem"),
      field("kind", "fields.kind", "select", {
        options: options("technical_reference", "historical_reference", "planning_assumption"),
      }),
      field("source_name", "fields.sourceName"),
      field("source_version", "fields.sourceVersion"),
      field("effective_date", "fields.effectiveDate", "date"),
      field("notes", "fields.notes", "textarea"),
    ],
    columns: [
      col("commodity", "fields.commodity", "status"),
      col("metric", "fields.metric"),
      col("target_value", "fields.targetValue", "number"),
      col("age_from", "fields.ageFrom", "number"),
      col("age_to", "fields.ageTo", "number"),
      col("kind", "fields.kind", "status"),
      col("effective_date", "fields.effectiveDate", "date"),
    ],
  },
  population_movements: {
    table: "population_movements",
    fields: [
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code"), required: true }),
      field("date", "fields.date", "date", { required: true }),
      field("type", "fields.type", "select", {
        options: options("placement", "doa", "mortality", "culling", "live_sale", "harvest", "transfer_in", "transfer_out", "adjustment"),
        required: true,
      }),
      field("quantity", "fields.quantity", "number", { required: true }),
      field("counterparty_batch_id", "fields.counterparty", "select", { reference: ref("batches", "code") }),
      field("approved", "fields.approved", "select", { options: options("false", "true") }),
      field("reason", "fields.reason"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("type", "fields.type", "status"),
      col("quantity", "fields.quantity", "number"),
      col("counterparty_batch_id", "fields.counterparty", "status"),
    ],
  },
  weight_records: {
    table: "weight_records",
    fields: [
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code"), required: true }),
      field("date", "fields.date", "date", { required: true }),
      field("age_days", "fields.ageDays", "number"),
      field("sample_count", "fields.sampleCount", "number", { required: true }),
      field("total_sample_gram", "fields.totalSampleGram", "number", { required: true }),
      field("avg_weight_g", "fields.avgWeightGram", "number"),
      field("sd_g", "fields.sd"),
      field("method", "fields.method"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("age_days", "fields.ageDays", "number"),
      col("sample_count", "fields.sampleCount", "number"),
      col("avg_weight_g", "fields.avgWeightGram", "number"),
      col("sd_g", "fields.sd", "number"),
    ],
  },
  feed_records: {
    table: "feed_records",
    fields: [
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code"), required: true }),
      field("date", "fields.date", "date", { required: true }),
      field("item_id", "fields.item", "select", { reference: ref("inventory_items") }),
      field("phase", "fields.phase"),
      field("given_qty_kg", "fields.givenQty", "number"),
      field("returned_qty_kg", "fields.returnedQty", "number"),
      field("leftover_qty_kg", "fields.leftoverQty", "number"),
      field("unit_price", "fields.unitPrice", "number"),
      field("warehouse", "fields.warehouse"),
      field("recorder", "fields.recorder"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("item_id", "fields.item", "status"),
      col("phase", "fields.phase", "status"),
      col("given_qty_kg", "fields.givenQty", "number"),
      col("used_qty_kg", "fields.usedQty", "number"),
    ],
  },
  egg_productions: {
    table: "egg_productions",
    fields: [
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code"), required: true }),
      field("date", "fields.date", "date", { required: true }),
      field("total_eggs", "fields.totalEggs", "number", { required: true }),
      field("good_eggs", "fields.goodEggs", "number"),
      field("cracked_eggs", "fields.crackedEggs", "number"),
      field("dirty_eggs", "fields.dirtyEggs", "number"),
      field("floor_eggs", "fields.floorEggs", "number"),
      field("cull_eggs", "fields.cullEggs", "number"),
      field("total_weight_gram", "fields.totalWeightGram", "number"),
      field("live_population", "fields.livePopulation", "number"),
      field("note", "fields.notes", "textarea"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("batch_id", "fields.batch", "status"),
      col("total_eggs", "fields.totalEggs", "number"),
      col("good_eggs", "fields.goodEggs", "number"),
      col("cracked_eggs", "fields.crackedEggs", "number"),
      col("total_weight_gram", "fields.totalWeightGram", "number"),
    ],
  },
  harvests: {
    table: "harvests",
    fields: [
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code"), required: true }),
      field("date", "fields.date", "date", { required: true }),
      field("birds", "fields.birds", "number", { required: true }),
      field("live_weight_kg", "fields.liveWeight", "number", { required: true }),
      field("dasar_bobot", "fields.weightBasis", "select", {
        options: options("live", "carcass"),
        required: true,
      }),
      field("buyer_id", "fields.buyer", "select", {
        reference: ref("partners"),
        filterRoles: ["buyer", "both"],
      }),
      field("potongan_bobot_kg", "fields.weightDeduction", "number"),
      field("harga_per_kg", "fields.pricePerKg", "number", { required: true }),
      field("net_weight_preview", "fields.netWeightAndAmount", "preview"),
      field("biaya_angkut", "fields.transportCost", "number"),
      field("payment_term", "fields.paymentTerm", "select", { options: options("cash", "tempo"), required: true }),
      field("due_date", "fields.dueDate", "date"),
      field("paid_amount", "fields.paidAmount", "number"),
      field("payment_status", "fields.paymentStatus", "select", { options: options("unpaid", "partial", "paid") }),
      field("note", "fields.notes", "textarea"),
    ],
    columns: [
      col("batch_id", "fields.batch", "status"),
      col("date", "fields.date", "date"),
      col("birds", "fields.birds", "number"),
      col("live_weight_kg", "fields.liveWeight", "number"),
      col("dasar_bobot", "fields.weightBasis", "status"),
      col("potongan_bobot_kg", "fields.weightDeduction", "number"),
      col("harga_per_kg", "fields.pricePerKg", "currency"),
      col("net_weight_kg", "fields.netWeight", "number"),
      col("net_amount", "fields.netAmount", "currency"),
      col("biaya_angkut", "fields.transportCost", "currency"),
    ],
  },
  product_movements: {
    table: "product_inventory_movements",
    fields: [
      field("product_name", "fields.productName", "text", { required: true }),
      field("type", "fields.type", "select", { options: options("in", "out", "return", "adjustment") }),
      field("quantity_kg", "fields.quantityKg", "number"),
      field("unit_price", "fields.unitPrice", "number"),
      field("partner_id", "fields.partner", "select", { reference: ref("partners") }),
      field("reference", "fields.reference"),
    ],
    columns: [
      col("product_name", "fields.productName"),
      col("type", "fields.type", "status"),
      col("quantity_kg", "fields.quantityKg", "number"),
      col("unit_price", "fields.unitPrice", "currency"),
    ],
  },
  sales: {
    table: "sales",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("buyer_id", "fields.buyer", "select", { reference: ref("partners") }),
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code") }),
      field("product", "fields.productName", "text", { required: true }),
      field("quantity", "fields.quantity", "number"),
      field("unit", "fields.unit"),
      field("unit_price", "fields.unitPrice", "number"),
      field("gross_amount", "fields.grossAmount", "number"),
      field("discount", "fields.discount", "number"),
      field("returns_amount", "fields.returnsAmount", "number"),
      field("deductions", "fields.deductions", "number"),
      field("net_amount", "fields.netAmount", "number"),
      field("payment_term", "fields.paymentTerm", "select", { options: options("cash", "tempo"), required: true }),
      field("due_date", "fields.dueDate", "date"),
      field("paid_amount", "fields.paidAmount", "number"),
      field("payment_status", "fields.paymentStatus", "select", { options: options("unpaid", "partial", "paid") }),
      field("reference", "fields.reference"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("product", "fields.productName"),
      col("quantity", "fields.quantity", "number"),
      col("net_amount", "fields.netAmount", "currency"),
      col("payment_term", "fields.paymentTerm", "status"),
      col("payment_status", "fields.paymentStatus", "status"),
      col("due_date", "fields.dueDate", "date"),
    ],
  },
  financial_transactions: {
    table: "financial_transactions",
    fields: [
      field("date", "fields.date", "date", { required: true }),
      field("account", "fields.account"),
      field("wallet_id", "fields.wallet", "select", { reference: ref("wallets") }),
      field("direction", "fields.direction", "select", { options: options("in", "out") }),
      field("amount", "fields.amount", "number"),
      field("description", "fields.description"),
      field("source_table", "fields.sourceTable"),
    ],
    columns: [
      col("date", "fields.date", "date"),
      col("wallet_id", "fields.wallet", "status"),
      col("direction", "fields.direction", "status"),
      col("amount", "fields.amount", "currency"),
      col("description", "fields.description"),
    ],
  },
  cost_allocations: {
    table: "cost_allocations",
    fields: [
      field("batch_id", "fields.batch", "select", { reference: ref("batches", "code"), required: true }),
      field("basis", "fields.basis"),
      field("period_start", "fields.from", "date"),
      field("period_end", "fields.to", "date"),
      field("amount", "fields.amount", "number"),
      field("note", "fields.notes", "textarea"),
    ],
    columns: [
      col("batch_id", "fields.batch", "status"),
      col("basis", "fields.basis"),
      col("period_start", "fields.from", "date"),
      col("period_end", "fields.to", "date"),
      col("amount", "fields.amount", "currency"),
    ],
  },
  budget_simulations: {
    table: "budget_simulations",
    fields: [
      field("name", "fields.name", "text", { required: true }),
      field("commodity", "fields.commodity", "select", { options: options("broiler", "pejantan", "layer") }),
      field("scenario", "fields.scenario", "select", { options: options("conservative", "base", "optimistic") }),
      field("assumptions", "fields.assumptions", "textarea"),
      field("outputs", "fields.outputs", "textarea"),
      field("version", "fields.version"),
    ],
    columns: [
      col("name", "fields.name"),
      col("commodity", "fields.commodity", "status"),
      col("scenario", "fields.scenario", "status"),
      col("version", "fields.version"),
    ],
  },
  audit_logs: {
    table: "audit_logs",
    readOnly: true,
    fields: [],
    columns: [
      col("created_at", "fields.createdAt", "date"),
      col("table_name", "fields.tableName"),
      col("record_id", "fields.recordId"),
      col("action", "fields.action", "status"),
      col("reason", "fields.reason"),
    ],
  },
};

export const resourceTabs: Record<
  string,
  Array<{ key: string; labelKey: string }>
> = {
  "livestock-data": [
    { key: "commodities", labelKey: "sections.commodities" },
    { key: "cages", labelKey: "sections.cages" },
    { key: "batches", labelKey: "sections.batches" },
    { key: "partners", labelKey: "sections.partners" },
    { key: "maintenance", labelKey: "sections.maintenance" },
    { key: "strains", labelKey: "sections.strains" },
    { key: "benchmark_profiles", labelKey: "sections.benchmarks" },
  ],
  "livestock-operations": [
    { key: "population_movements", labelKey: "sections.populationLedger" },
    { key: "daily_inputs", labelKey: "sections.dailyInput" },
    { key: "feed_records", labelKey: "sections.feedUsage" },
    { key: "weight_records", labelKey: "sections.weightRecords" },
    { key: "egg_productions", labelKey: "sections.eggProduction" },
    { key: "weighings", labelKey: "sections.weighing" },
    { key: "feed_consumption", labelKey: "sections.feedConsumption" },
    { key: "death_losses", labelKey: "sections.deathLoss" },
    { key: "harvest_sales", labelKey: "sections.harvestSales" },
  ],
  "livestock-health": [
    { key: "vaccination_schedules", labelKey: "sections.vaccination" },
    { key: "medicine_admin", labelKey: "sections.medicine" },
    { key: "health_history", labelKey: "sections.healthHistory" },
    { key: "disease_monitoring", labelKey: "sections.diseaseMonitoring" },
  ],
  inventory: [
    { key: "feed_stock", labelKey: "sections.feedReady" },
    { key: "feed_purchases", labelKey: "sections.feedPurchases" },
    { key: "inventory_items", labelKey: "sections.feedStock" },
    { key: "goods_movements", labelKey: "sections.goodsMovement" },
    { key: "product_movements", labelKey: "sections.productStock" },
    { key: "stock_history", labelKey: "sections.stockHistory" },
  ],
  finance: [
    { key: "wallets", labelKey: "sections.wallets" },
    { key: "sales", labelKey: "sections.sales" },
    { key: "incomes", labelKey: "sections.income" },
    { key: "expenses", labelKey: "sections.expense" },
    { key: "batch_costs", labelKey: "sections.batchCost" },
    { key: "cost_allocations", labelKey: "sections.costAllocations" },
    { key: "financial_transactions", labelKey: "sections.cashflow" },
    { key: "audit_logs", labelKey: "sections.auditLogs" },
  ],
  planning: [
    { key: "budget_simulations", labelKey: "sections.simulations" },
  ],
};
