export interface BaseRow {
  id: string;
  user_id: string;
  created_at: string;
}

type Row<T> = BaseRow & T;

export type Commodity = Row<{
  name: string;
  code: string | null;
  description: string | null;
}>;
export type Partner = Row<{
  name: string;
  type: string;
  phone: string | null;
  address: string | null;
}>;
export type Cage = Row<{
  name: string;
  code: string | null;
  commodity_id: string | null;
  capacity: number | null;
  location: string | null;
}>;
export type Batch = Row<{
  code: string;
  commodity_id: string | null;
  cage_id: string | null;
  initial_population: number;
  current_population: number;
  start_date: string;
  end_date: string | null;
  status: string;
  supplier_id: string | null;
}>;
export type DailyInput = Row<{
  date: string;
  batch_id: string | null;
  temperature: number | null;
  humidity: number | null;
  mortality: number;
  notes: string | null;
}>;
export type FeedConsumption = Row<{
  date: string;
  batch_id: string | null;
  quantity_kg: number;
  notes: string | null;
}>;
export type Weighing = Row<{
  date: string;
  batch_id: string | null;
  sample_count: number;
  average_weight_kg: number;
  notes: string | null;
}>;
export type HarvestSale = Row<{
  date: string;
  batch_id: string | null;
  quantity: number;
  price_per_kg: number;
  buyer_id: string | null;
  notes: string | null;
}>;
export type Income = Row<{
  date: string;
  category: string;
  description: string | null;
  amount: number;
  batch_id: string | null;
  partner_id: string | null;
}>;
export type Expense = Row<{
  date: string;
  category: string;
  description: string | null;
  amount: number;
  partner_id: string | null;
}>;
export type BatchCost = Row<{
  date: string;
  batch_id: string | null;
  category: string;
  description: string | null;
  amount: number;
}>;
export type InventoryItem = Row<{
  name: string;
  category: string;
  unit: string;
  quantity: number;
  min_quantity: number;
  unit_cost: number;
}>;
export type StockHistory = Row<{
  item_id: string | null;
  date: string;
  change_qty: number;
  balance: number;
  reference: string | null;
}>;

export type New<T extends BaseRow> = Omit<T, keyof BaseRow> & {
  user_id?: string;
};
export type Patch<T extends BaseRow> = Partial<New<T>>;

export type TableRow = {
  commodities: Commodity;
  partners: Partner;
  cages: Cage;
  batches: Batch;
  maintenance: BaseRow;
  daily_inputs: DailyInput;
  feed_consumption: FeedConsumption;
  weighings: Weighing;
  death_losses: BaseRow;
  harvest_sales: HarvestSale;
  vaccination_schedules: BaseRow;
  medicine_admin: BaseRow;
  health_history: BaseRow;
  disease_monitoring: BaseRow;
  inventory_items: InventoryItem;
  goods_movements: BaseRow;
  stock_history: StockHistory;
  incomes: Income;
  expenses: Expense;
  batch_costs: BatchCost;
};

export type TableName = keyof TableRow;
