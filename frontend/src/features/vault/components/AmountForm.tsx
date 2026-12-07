import { useId, useState, type FormEvent } from "react";
import { ethToWei } from "@lab/utils/currency";
import { normalizeError } from "@lab/utils/errors";
import { Button } from "../../../shared/components/Button";

export interface AmountFormProps {
  operation: "Deposit" | "Withdraw";
  disabled: boolean;
  onSubmit: (amountEth: string) => Promise<boolean>;
}
export function AmountForm({ operation, disabled, onSubmit }: AmountFormProps) {
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      if (ethToWei(amount) <= 0n)
        throw new Error("Enter an amount greater than zero.");
      if (await onSubmit(amount)) setAmount("");
    } catch (error: unknown) {
      setError(normalizeError(error).message);
    }
  }
  return (
    <form
      aria-label={`${operation} ETH`}
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <label htmlFor={id}>
        {operation} amount <span className="muted">(ETH)</span>
      </label>
      <div className="amount-row">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          disabled={disabled}
        />
        <Button type="submit" disabled={disabled || !amount}>
          {operation}
        </Button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
