// What the demo screens show, and which money moved between two looks at it.
export type Person = {
  seat: number; // 1 to 5, the figure's place
  name: string;
  address: string;
  balance: number; // ORB
  you: boolean;
  joined: boolean;
  paid: boolean;
  deposit: number;
  claimed: boolean;
};

export type LobbyView = {
  slug: string;
  amount: number;
  status: "open" | "starting" | "active" | "completed" | "closed";
  circle: string | null;
  activity: { text: string; state: "waiting" | "done" | "failed" }[];
  size: number;
  pot: number;
  month: number; // months completed
  receiver: string | null; // who gets the next pot
  lastPayout: { address: string; amount: number } | null;
  seats: (Person | null)[];
};

export type Move = { seat: number; amount: number; to: "pot" | "person" };

/** Money only moves between a person and the pot, so a changed balance says which way it went. */
export function moves(before: LobbyView, after: LobbyView): Move[] {
  return after.seats.flatMap((now) => {
    const was = now && before.seats[now.seat - 1];
    if (!now || !was || was.address !== now.address || was.balance === now.balance) return [];
    const change = now.balance - was.balance;
    return [{ seat: now.seat, amount: Math.abs(change), to: change < 0 ? ("pot" as const) : ("person" as const) }];
  });
}

/** One plain sentence about the guest's own money. */
export function guestStory(view: LobbyView, you: Person): string {
  if (view.status === "open") return "Waiting for the host to start the circle.";
  if (view.status === "starting") return you.joined ? "Your deposit is locked. Waiting for the others." : "Your deposit is about to be locked.";
  if (view.status === "completed") return `The circle is complete. Your deposit is back and your balance is ${you.balance} ORB.`;
  if (view.status === "closed") return "The host has ended this circle.";
  const received = view.lastPayout?.address === you.address ? `You just received ${view.lastPayout.amount} ORB. ` : "";
  const next = view.receiver === you.address ? "You receive the next pot." : "";
  const owe = view.month >= view.size ? "" : you.paid ? `You have paid month ${view.month + 1}. Waiting for the others. ` : `Month ${view.month + 1} is waiting for your payment. `;
  return `${received}${owe}${view.month} of ${view.size} months done. ${you.deposit} ORB of yours is held as a deposit. ${next}`.trim();
}
