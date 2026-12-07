import { AmountForm, type AmountFormProps } from "./AmountForm";
export function DepositForm(props: Omit<AmountFormProps, "operation">) {
  return <AmountForm operation="Deposit" {...props} />;
}
