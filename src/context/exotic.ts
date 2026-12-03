import { types } from 'node:util';

/** Supported Node internal-slot predicates; crypto property-reading predicates are excluded. */
export function isKnownExotic(value: object): boolean {
 return types.isDate(value) || types.isRegExp(value) || types.isMap(value) || types.isSet(value) ||
  types.isWeakMap(value) || types.isWeakSet(value) || types.isAnyArrayBuffer(value) ||
  types.isArrayBufferView(value) || types.isBoxedPrimitive(value) || types.isNativeError(value) ||
  types.isPromise(value) || types.isArgumentsObject(value) || types.isMapIterator(value) ||
  types.isSetIterator(value) || types.isGeneratorObject(value) || types.isModuleNamespaceObject(value) ||
  types.isExternal(value);
}
