// Set before loading the existing runner, Hardhat configuration, or providers.
// No URL, address, command, or target can be supplied by the dashboard.
process.env.LOCAL_SECURITY_REGRESSION = "isolated";

void import("./run-tests")
  .then(({ runTests }) => runTests())
  .then(() => {
    console.log(
      "Isolated regression complete on 127.0.0.1:8546; evidence saved in reports/latest-security.json. Use npm run demo:run for the live dashboard scenario.",
    );
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
