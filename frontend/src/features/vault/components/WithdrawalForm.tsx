import { AmountForm, type AmountFormProps } from "./AmountForm";
export function WithdrawalForm(props: Omit<AmountFormProps, "operation">) {
  return <AmountForm operation="Withdraw" {...props} />;
}
