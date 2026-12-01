import type { CommandContext } from "./types";
import { getActiveBills, deleteBill } from "../db/index";
import { pickBill } from "../lib/pick";
import { formatBRL } from "../lib/format";

export async function rmconta({ jid, args, send }: CommandContext): Promise<void> {
  if (!args.trim()) {
    await send("Uso: !rmconta <nome da conta>\nEx: !rmconta luz");
    return;
  }

  const pick = pickBill(`${jid}:rmconta`, args, getActiveBills());

  if (pick.kind === "none") {
    await send(`Nenhuma conta encontrada para "${args}".`);
    return;
  }

  if (pick.kind === "many") {
    const opts = pick.options.map((b, i) => `${i + 1}. ${b.name} - ${formatBRL(b.amount)}`).join("\n");
    await send(`Qual conta remover?\n${opts}\n\nDigite !rmconta com o número ou o nome exato.`);
    return;
  }

  const bill = pick.bill;
  deleteBill(bill.id);
  await send(`🗑️ Conta *${bill.name}* removida.`);
}
