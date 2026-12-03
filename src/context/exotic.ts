import { types } from 'node:util';

/**
 * Legacy Node Crypto predicates read internal symbols. Only call them after
 * proving those reads cannot invoke caller-controlled accessors or proxy traps.
 */
export function isKnownExotic(value: object): boolean {
 if (types.isProxy(value)) return true;
 const array = Array.isArray(value);
 const prototype = Object.getPrototypeOf(value);
 if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) return true;
 if (Object.getOwnPropertySymbols(value).length) return true;
 let current = prototype;
 while (current !== null) {
  if (types.isProxy(current)) return true;
  const symbols = Object.getOwnPropertySymbols(current);
  for (let i = 0; i < symbols.length; i++) {
   const descriptor = Object.getOwnPropertyDescriptor(current, symbols[i]);
   if (!descriptor || !Object.hasOwn(descriptor, 'value')) return true;
  }
  const next = Object.getPrototypeOf(current);
  if (current === Array.prototype && next !== Object.prototype) return true;
  if (current === Object.prototype && next !== null) return true;
  current = next;
 }
 if (types.isKeyObject(value) || types.isCryptoKey(value)) return true;
 return types.isDate(value) || types.isRegExp(value) || types.isMap(value) || types.isSet(value) ||
  types.isWeakMap(value) || types.isWeakSet(value) || types.isAnyArrayBuffer(value) ||
  types.isArrayBufferView(value) || types.isBoxedPrimitive(value) || types.isNativeError(value) ||
  types.isPromise(value) || types.isArgumentsObject(value) || types.isMapIterator(value) ||
  types.isSetIterator(value) || types.isGeneratorObject(value) || types.isModuleNamespaceObject(value) ||
  types.isExternal(value);
}
