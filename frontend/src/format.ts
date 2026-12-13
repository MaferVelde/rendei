const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
});

export const cash = (amount: string | null) =>
  amount === null ? "Pendiente" : mxn.format(Number(amount));

export const pieces = (count: number) => count + (count === 1 ? " pieza" : " piezas");
export const sales = (count: number) => count + (count === 1 ? " venta" : " ventas");
export const lots = (count: number) => count + (count === 1 ? " lote" : " lotes");
