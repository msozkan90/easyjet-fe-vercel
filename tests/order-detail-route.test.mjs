import assert from "node:assert/strict";
import test from "node:test";
import { decodeOrderNumberParam } from "../src/utils/orderDetailRoute.mjs";

test("reads the original remake order number from the encoded detail route", () => {
  assert.equal(decodeOrderNumberParam("4256565341%232"), "4256565341#2");
});

test("decodes URL segments once, preserving literal percent escapes in order numbers", () => {
  assert.equal(decodeOrderNumberParam("API%2523%233"), "API%23#3");
});

test("accepts legacy, unencoded and missing order numbers", () => {
  assert.equal(decodeOrderNumberParam("4256565341-2"), "4256565341-2");
  assert.equal(decodeOrderNumberParam("4256565341#2"), "4256565341#2");
  assert.equal(decodeOrderNumberParam("API%#2"), "API%#2");
  assert.equal(decodeOrderNumberParam(undefined), "");
});
