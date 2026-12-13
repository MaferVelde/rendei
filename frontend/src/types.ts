// Subconjunto de Simulation v1 que utiliza la interfaz.
export type Form = Record<string, string>;
export type FieldErrors = Record<string, string>;

export type Line = {
  material: {
    id: string;
    name: string;
    usage: string;
    unit: string;
    packaging: boolean;
  };
  offer: { unit: string; quantity: string; reference_price: string | null } | null;
  consumed: string | null;
  unit: string;
  usage_per_piece: string;
  cost_per_piece: string | null;
  remaining_quantity: string | null;
  remaining_value: string | null;
  capacity: number | null;
  price_source: "personalizado" | "estimado" | "pendiente";
  applied_price: string | null;
  packages: number | null;
};

export type Order = {
  capacity: number | null;
  supplier_id: string;
  total: string | null;
  shipping: string | null;
  consumed: string | null;
  inventory_value: string | null;
  shortfall: string | null;
  cash_remaining: string | null;
  lines: Line[];
  limiting_ids: string[];
  issues: string[];
};

export type Result = {
  comparison: { orders: Order[]; cheapest_ids: string[]; max_savings: string | null };
  supplier_id: string;
  production: {
    planned_monthly_units: number;
    additional_batches?: number;
    variable_per_batch: string;
    variable_per_piece: string;
    full_cost_per_piece: string | null;
    labor: string;
    other_variable_costs: string;
  } | null;
  monthly: {
    sale_price: string | null;
    suggested_price: string | null;
    profit_per_piece: string | null;
    margin_gap?: string | null;
    warnings?: string[];
    profit: string;
    break_even_units: number | null;
    revenue: string;
    monthly_cost: string;
    actual_margin: string | null;
    units_sold: number;
  } | null;
};

export type Simulation = {
  original: Result;
  scenario: Result;
  profit_change: string | null;
  required_units: number | null;
  required_units_full_batches: number | null;
  required_batches: number | null;
};
