import { account } from "./account";
import { common } from "./common";
import { orders } from "./orders";
import { shop } from "./shop";

export const dictionaries = { common, shop, orders, account };
export type Namespace = keyof typeof dictionaries;
