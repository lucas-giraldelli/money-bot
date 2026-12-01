import type { CommandContext } from "./types";
import {
  getActiveBills,
  getPaymentsForMonth,
  unmarkPaid,
  ensureMonthPayments,
  getLastWeeklyPayment,
  undoWeeklyPayment,
} from "../db/index";
import { pickBill } from "../lib/pick";
import { currentMonth, formatBRL } from "../lib/format";
import { dueDatesBetween, formatWeeks, DEFAULT_WEEKDAY } from "../lib/weekly";

export async function unpago({ jid, args, send }: CommandContext): Promise<void> {
  if (!args.trim()) {
    await send("Uso: !unpago <nome da conta>\nEx: !unpago luz");
    return;
  }

  const month = currentMonth();
  ensureMonthPayments(month);

  const pick = pickBill(`${jid}:unpago`, args, getActiveBills());

  if (pick.kind === "none") {
    await send(`Nenhuma conta encontrada para "${args}".`);
    return;
  }

  if (pick.kind === "many") {
    const opts = pick.options.map((b, i) => `${i + 1}. ${b.name} - ${formatBRL(b.amount)}`).join("\n");
    await send(`Qual conta?\n${opts}\n\nDigite !unpago com o número ou o nome exato.`);
    return;
  }

  const bill = pick.bill;

  if (bill.frequency === "weekly") {
    const last = getLastWeeklyPayment(bill.id);
    if (!last) {
      await send(`Nenhum pagamento de ${bill.name} para desfazer.`);
      return;
    }
    undoWeeklyPayment(last);
    const weekday = bill.weekday ?? DEFAULT_WEEKDAY;
    const weeks = dueDatesBetween(last.prev_paid_through, last.paid_through, weekday);
    const label = weeks.length > 0 ? ` ${formatWeeks(weeks, weekday)}` : "";
    await send(`↩️ *${bill.name}*${label} desmarcada - ${formatBRL(last.amount)}`);
    return;
  }

  const payments = getPaymentsForMonth(month);
  const existing = payments.find((p) => p.bill_id === bill.id);

  if (!existing?.paid_at) {
    await send(`⏳ ${bill.name} já estava como pendente.`);
    return;
  }

  unmarkPaid(bill.id, month);
  await send(`↩️ *${bill.name}* desmarcada - volta para pendentes.`);
}
