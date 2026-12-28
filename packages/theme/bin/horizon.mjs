#!/usr/bin/env node
import { runHorizonCli } from "../dist/cli/index.mjs";

await runHorizonCli(process.argv.slice(2));
