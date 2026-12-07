import { expect } from "chai";
import { ethToWei, formatBalance, weiToEth } from "../../src/utils/currency";

describe("Exact currency conversion", () => {
  it("round trips one wei and balances larger than Number.MAX_SAFE_INTEGER", () => {
    for (const wei of [1n, 123456789012345678901234567890n]) {
      expect(ethToWei(weiToEth(wei))).to.equal(wei);
    }
    expect(formatBalance(ethToWei("1.000000000000000001"))).to.equal(
      "1.000000000000000001 ETH",
    );
  });
  it("rejects imprecise, negative, exponent, and nondecimal input", () => {
    for (const invalid of ["0.0000000000000000001", "-1", "1e3", "NaN", ""]) {
      expect(() => ethToWei(invalid)).to.throw();
    }
  });
});
