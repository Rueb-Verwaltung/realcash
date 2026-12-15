var LibFints = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // eintrag.js
  var eintrag_exports = {};
  __export(eintrag_exports, {
    FinTSClient: () => FinTSClient,
    FinTSConfig: () => FinTSConfig
  });

  // shim.js
  var B64 = (u8) => {
    let s = "";
    for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
    return btoa(s);
  };
  var RBuffer = class _RBuffer extends Uint8Array {
    static isBuffer(x) {
      return x instanceof _RBuffer;
    }
    static from(wert, kod) {
      if (typeof wert !== "string") return new _RBuffer(wert);
      if (kod === "base64") {
        const s = atob(wert.replace(/\s+/g, ""));
        const b = new _RBuffer(s.length);
        for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
        return b;
      }
      if (kod === "latin1" || kod === "binary") {
        const b = new _RBuffer(wert.length);
        for (let i = 0; i < wert.length; i++) b[i] = wert.charCodeAt(i) & 255;
        return b;
      }
      const u = new TextEncoder().encode(wert);
      return new _RBuffer(u.buffer, u.byteOffset, u.length);
    }
    toString(kod) {
      if (kod === "base64") return B64(this);
      if (kod === "latin1" || kod === "binary") {
        let s = "";
        for (let i = 0; i < this.length; i += 32768) s += String.fromCharCode.apply(null, this.subarray(i, i + 32768));
        return s;
      }
      return new TextDecoder("utf-8").decode(this);
    }
  };
  function fintsFetch(url, opt) {
    const br = globalThis.LibFintsBruecke;
    if (!br) return Promise.reject(new Error("Keine Br\xFCcke eingestellt"));
    return globalThis.fetch(br + (br.includes("?") ? "&" : "?") + "ziel=" + encodeURIComponent(String(url)), opt);
  }

  // node_modules/lib-fints/dist/format.js
  function finTsEncode(value) {
    return value.replace(/([?:+'@])/g, "?$1");
  }
  function finTsDecode(value) {
    return value.replace(/\?([?:+'@])/g, "$1");
  }

  // node_modules/lib-fints/dist/dataElements/DataElement.js
  var DataElement = class {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      __publicField(this, "name");
      __publicField(this, "minCount");
      __publicField(this, "maxCount");
      __publicField(this, "minVersion");
      __publicField(this, "maxVersion");
      this.name = name;
      this.minCount = minCount;
      this.maxCount = maxCount;
      this.minVersion = minVersion;
      this.maxVersion = maxVersion;
      if (minCount < 0 || maxCount < 0 || minCount > maxCount) {
        throw new Error("invalid count range");
      }
      if (minVersion && maxVersion && minVersion > maxVersion) {
        throw new Error("invalid version range");
      }
    }
    maxValueCount(version) {
      return this.isInVersion(version) ? 1 : 0;
    }
    isInVersion(version) {
      return (!this.minVersion || version >= this.minVersion) && (!this.maxVersion || version <= this.maxVersion);
    }
    toString(value) {
      if (value !== void 0 && value !== null && value !== "") {
        return `${this.name}: ${value}`;
      } else if (this.minCount > 0) {
        return `${this.name}: <MISSING>`;
      } else {
        return "";
      }
    }
  };

  // node_modules/lib-fints/dist/dataElements/Text.js
  var Text = class extends DataElement {
    constructor(name, minCount = 0, maxCount = 1, maxLength, minVersion, maxVersion) {
      super(name, minCount, maxCount, minVersion, maxVersion);
      __publicField(this, "maxLength");
      this.maxLength = maxLength;
    }
    encode(value) {
      if (!value) {
        return "";
      }
      if (this.maxLength && value.length > this.maxLength) {
        throw Error("a Text value must not exceed its maximum length");
      }
      return finTsEncode(value.trim());
    }
    decode(text) {
      return finTsDecode(text);
    }
  };

  // node_modules/lib-fints/dist/encoder.js
  function encodeElements(values, elements, separator, version, context) {
    const isArray = Array.isArray(values);
    if (!values || isArray && values.length === 0 || !isArray && Object.keys(values).length === 0) {
      if (context.length >= 3) {
        return separator.repeat(elements.reduce((sum, element) => sum + element.maxValueCount(version), 0) - 1);
      }
      return "";
    }
    if (isArray && values.length !== elements.length) {
      throw new Error(`Values to encode don't match number of elements (${values.length} <> ${elements.length}) when encoding '${context.join("->")}'`);
    }
    const textValues = [];
    let elementIndex = 0;
    while (elementIndex < elements.length) {
      const element = elements[elementIndex];
      if (!element.isInVersion(version)) {
        elementIndex++;
        continue;
      }
      if (isArray) {
        if (elementIndex >= values.length) {
          if (elementIndex < element.minCount) {
            throw new Error(`There are not enough values for all mandatory elements when encoding '${context.join("->")}'`);
          }
        }
        if (element.maxCount > 1) {
          const elementValue = values[elementIndex];
          textValues.push(Array.isArray(elementValue) ? elementValue.map((value) => element.encode(value, context, version)).join(separator) : void 0);
        } else {
          textValues.push(element.encode(values[elementIndex], context, version));
        }
      } else {
        if (element.maxCount > 1) {
          const elementValue = values[element.name];
          textValues.push(Array.isArray(elementValue) ? elementValue.map((value) => element.encode(value, context, version)).join(separator) : void 0);
        } else {
          textValues.push(element.encode(values[element.name], context, version));
        }
      }
      elementIndex++;
    }
    if (context.length < 3) {
      textValues.splice(textValues.findLastIndex((text) => !!text && text !== ":") + 1);
    }
    return textValues.join(separator);
  }

  // node_modules/lib-fints/dist/dataElements/AlphaNumeric.js
  var AlphaNumeric = class extends DataElement {
    constructor(name, minCount = 0, maxCount = 1, maxLength, minVersion, maxVersion) {
      super(name, minCount, maxCount, minVersion, maxVersion);
      __publicField(this, "maxLength");
      this.maxLength = maxLength;
    }
    encode(value) {
      if (!value) {
        return "";
      }
      if (value.indexOf("\n") >= 0 || value.indexOf("\r") >= 0) {
        throw Error(`the AlphaNumeric value '${this.name}' must not contain CR or LF characters`);
      }
      if (this.maxLength && value.toString().length > this.maxLength) {
        throw Error(`the AlphaNumeric value '${this.name}' must not exceed its maximum length`);
      }
      return finTsEncode(value.trim());
    }
    decode(text) {
      return finTsDecode(text);
    }
  };

  // node_modules/lib-fints/dist/dataElements/Numeric.js
  var Numeric = class extends DataElement {
    constructor(name, minCount = 0, maxCount = 1, maxLength, minVersion, maxVersion) {
      super(name, minCount, maxCount, minVersion, maxVersion);
      __publicField(this, "maxLength");
      this.maxLength = maxLength;
    }
    encode(value) {
      if (value === void 0 || value === null) {
        return "";
      }
      if (!Number.isInteger(value) || value < 0) {
        throw Error(`the Numeric value '${this.name}' must be a positive integer`);
      }
      if (this.maxLength && value.toString().length > this.maxLength) {
        throw Error(`the Numeric value '${this.name}' must not exceed its maximum length`);
      }
      return value.toString();
    }
    decode(text) {
      return Number.parseInt(text, 10);
    }
    static decode(text) {
      return Number.parseInt(text, 10);
    }
  };

  // node_modules/lib-fints/dist/parser.js
  function splitBySeparator(text, separator) {
    const result = [];
    let pos = 0;
    for (let index = 0; index < text.length; index++) {
      const char = text[index];
      if (char === "@" && !isEscaped(text, index)) {
        const next = text.indexOf("@", index + 1);
        const length = next < 0 ? "" : text.slice(index + 1, next);
        if (/^\d+$/.test(length)) {
          index = next + Number(length);
        }
      } else if (char === separator && !isEscaped(text, index)) {
        result.push(text.slice(pos, index));
        pos = index + 1;
      }
    }
    if (pos < text.length) {
      result.push(text.slice(pos));
    }
    return result;
  }
  function isEscaped(text, pos) {
    let count = 0;
    while (pos > 0 && text[pos - 1] === "?") {
      count++;
      pos--;
    }
    return count % 2 === 1;
  }

  // node_modules/lib-fints/dist/decoder.js
  function decodeElements(text, elements, separator, version, context) {
    const isResultArray = elements.length === 1 && elements[0].maxCount > 1;
    let result = isResultArray ? [] : {};
    const textValues = splitBySeparator(text, separator);
    let valueIndex = 0;
    let elementIndex = 0;
    let elementCount = 0;
    while (elementIndex < elements.length) {
      const element = elements[elementIndex];
      if (element.isInVersion(version)) {
        let textValue;
        if (separator === ":") {
          textValue = textValues.slice(valueIndex, valueIndex + element.maxValueCount(version)).join(":");
          valueIndex += element.maxValueCount(version);
        } else {
          textValue = textValues[valueIndex];
          valueIndex++;
        }
        let value;
        if (!textValue) {
          value = void 0;
          if (elementCount < element.minCount) {
            throw new Error(`Mandatory value is missing for element '${element.name}' in '${context}'`);
          }
        } else {
          value = element.decode(textValue, version);
        }
        if (Array.isArray(result)) {
          if (element.maxCount > 1) {
            if (elements.length === 1) {
              result = [...result, value];
            } else {
              const currentValue = result[elementIndex];
              result[elementIndex] = Array.isArray(currentValue) ? [...currentValue, value] : [value];
            }
          } else {
            result[elementIndex] = value;
          }
        } else {
          if (element.maxCount > 1) {
            const currentValue = result[element.name];
            result[element.name] = Array.isArray(currentValue) ? [...currentValue, value] : [value];
          } else {
            result[element.name] = value;
          }
        }
      }
      elementCount++;
      if (valueIndex >= textValues.length) {
        if (elements.slice(elementIndex + 1).some((element2) => element2.isInVersion(version) && element2.minCount > 0)) {
          throw new Error(`Not all mandatory values are present in '${context}', expected a value for element '${elements[elementIndex + 1].name}'`);
        } else {
          break;
        }
      }
      if (elementCount >= element.maxCount) {
        elementIndex++;
        elementCount = 0;
      }
    }
    return result;
  }

  // node_modules/lib-fints/dist/dataGroups/DataGroup.js
  var DataGroup = class extends DataElement {
    constructor(name, elements, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, minCount, maxCount, minVersion, maxVersion);
      __publicField(this, "elements");
      this.elements = elements;
      if (!Array.isArray(elements)) {
        throw new Error("a FinTS data group must be initialized with an array");
      }
      if (elements.length <= 0) {
        throw new Error("cannot create a FinTS data group with no elements");
      }
    }
    maxValueCount(version) {
      return this.elements.reduce((count, element) => count + element.maxValueCount(version), 0);
    }
    encode(values, context, version) {
      if (!version) {
        throw new Error("version is required for encoding an element group");
      }
      const isSingleArray = this.elements.length === 1 && this.elements[0].maxCount > 1;
      return encodeElements(isSingleArray ? [values] : values, this.elements, ":", version, [
        ...context,
        this.name
      ]);
    }
    decode(text, version) {
      if (!text.replaceAll(":", "")) {
        return void 0;
      }
      if (!version) {
        throw new Error("version is required for decoding an element group");
      }
      return decodeElements(text, this.elements, ":", version, this.name);
    }
    toString(values) {
      if (!values) {
        return "";
      }
      const texts = this.elements.map((element) => {
        if (element.maxCount > 1) {
          if (this.elements.length === 1 && Array.isArray(values)) {
            return values.map((value) => element.toString(value)).join("; ");
          } else if (!Array.isArray(values)) {
            const currentValue = values[element.name];
            return Array.isArray(currentValue) ? currentValue.map((value) => element.toString(value)).join("; ") : element.toString(currentValue);
          }
        } else if (!Array.isArray(values)) {
          return element.toString(values[element.name]);
        }
        return element.toString(void 0);
      });
      return `[${texts.filter((text) => !!text).join(", ")}]`;
    }
  };

  // node_modules/lib-fints/dist/segmentHeader.js
  var SegmentHeaderGroup = class extends DataGroup {
    constructor() {
      super("segHeader", [
        new AlphaNumeric("segId", 1, 1, 6),
        new Numeric("segNr", 1, 1, 3),
        new Numeric("version", 1, 1, 3),
        new Numeric("refSegNr", 0, 1, 3)
      ], 1, 1);
    }
  };

  // node_modules/lib-fints/dist/segmentDefinition.js
  var _SegmentDefinition = class _SegmentDefinition {
    constructor(id) {
      __publicField(this, "id");
      this.id = id;
    }
    getElementsForVersion(version) {
      return this.elements.filter((element) => version >= (element.minVersion ?? 0) && version <= (element.maxVersion ?? Number.MAX_SAFE_INTEGER));
    }
    encode(data) {
      const headerText = _SegmentDefinition.header.encode(data.header, [data.header.segId], data.header.version);
      const elementsText = encodeElements(data, this.elements, "+", data.header.version, [
        data.header.segId
      ]);
      return `${headerText}+${elementsText}'`;
    }
  };
  __publicField(_SegmentDefinition, "header", new SegmentHeaderGroup());
  var SegmentDefinition = _SegmentDefinition;

  // node_modules/lib-fints/dist/partedSegment.js
  var _PARTED = class _PARTED extends SegmentDefinition {
    constructor() {
      super(_PARTED.Id);
      __publicField(this, "version", 1);
      __publicField(this, "elements", [new Text("rawData", 0, 1)]);
    }
  };
  __publicField(_PARTED, "Id", "PARTED");
  var PARTED = _PARTED;
  var PartedId = PARTED.Id;

  // node_modules/lib-fints/dist/unknownSegment.js
  var _UNKNOW = class _UNKNOW extends SegmentDefinition {
    constructor() {
      super(_UNKNOW.Id);
      __publicField(this, "version", 1);
      __publicField(this, "elements", [new Text("rawData", 0, 1)]);
    }
  };
  __publicField(_UNKNOW, "Id", "UNKNOW");
  var UNKNOW = _UNKNOW;
  var UnkownId = UNKNOW.Id;

  // node_modules/lib-fints/dist/dataElements/Binary.js
  var Binary = class extends DataElement {
    constructor(name, minCount = 0, maxCount = 1, maxLength, minVersion, maxVersion) {
      super(name, minCount, maxCount, minVersion, maxVersion);
      __publicField(this, "maxLength");
      this.maxLength = maxLength;
    }
    encode(value) {
      if (!value) {
        return "";
      }
      if (this.maxLength && value.length > this.maxLength) {
        throw Error(`the Binary value '${this.name}' must not exceed its maximum length`);
      }
      return `@${value.length}@${value}`;
    }
    /**
     * A binary value arrives as `@<length>@<data>`. The length is authoritative: it is the
     * only thing that tells data apart from the separators and escape characters that a
     * binary payload — a PDF, for instance — is full of. Returning everything after the
     * second `@` instead would hand out whatever the bank appended between the end of the
     * data and the next separator.
     */
    decode(text) {
      if (text[0] !== "@") {
        return text;
      }
      const lengthEnd = text.indexOf("@", 1);
      if (lengthEnd < 0) {
        return text;
      }
      const dataStart = lengthEnd + 1;
      const length = Number.parseInt(text.slice(1, lengthEnd), 10);
      return Number.isNaN(length) ? text.slice(dataStart) : text.slice(dataStart, dataStart + length);
    }
  };

  // node_modules/lib-fints/dist/dataElements/Identification.js
  var Identification = class extends AlphaNumeric {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, minCount, maxCount, 30, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/dataElements/Dat.js
  var Dat = class extends DataElement {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, minCount, maxCount, minVersion, maxVersion);
    }
    encode(value) {
      if (!value) {
        return "";
      }
      return value.toISOString().substring(0, 10).replaceAll("-", "");
    }
    decode(text) {
      return /* @__PURE__ */ new Date(`${text.substring(0, 4)}-${text.substring(4, 6)}-${text.substring(6)}`);
    }
    toString(value) {
      return super.toString(value?.toDateString());
    }
  };

  // node_modules/lib-fints/dist/dataElements/Time.js
  var Time = class extends DataElement {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, minCount, maxCount, minVersion, maxVersion);
    }
    encode(value) {
      if (!value) {
        return "";
      }
      return value.toISOString().substring(11, 19).replaceAll(":", "");
    }
    decode(text) {
      return /* @__PURE__ */ new Date(`1970-01-01T${text.substring(0, 2)}:${text.substring(2, 4)}:${text.substring(4)}Z`);
    }
    toString(value) {
      return super.toString(value?.toTimeString());
    }
  };

  // node_modules/lib-fints/dist/dataElements/Float.js
  var Float = class extends DataElement {
    constructor(name, minCount = 0, maxCount = 1, maxLength, minVersion, maxVersion) {
      super(name, minCount, maxCount, minVersion, maxVersion);
      __publicField(this, "maxLength");
      this.maxLength = maxLength;
    }
    encode(value) {
      if (value < 0) {
        throw Error(`the Float value '${this.name}' must be positive`);
      }
      if (this.maxLength && value.toString().length > this.maxLength) {
        throw Error(`the Float value '${this.name}' must not exceed its maximum length`);
      }
      const text = value.toString().replace(".", ",");
      return text.indexOf(",") >= 0 ? text : `${text},`;
    }
    decode(text) {
      return Number.parseFloat(text.replace(",", "."));
    }
  };

  // node_modules/lib-fints/dist/dataElements/Amount.js
  var Amount = class extends Float {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, minCount, maxCount, 15, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/dataElements/Currency.js
  var Currency = class extends AlphaNumeric {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, minCount, maxCount, 3, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/dataGroups/Money.js
  var MoneyGroup = class extends DataGroup {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, [new Amount("value", 1, 1), new Currency("currency", 1, 1)], minCount, maxCount, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/dataGroups/Balance.js
  var BalanceGroup = class extends DataGroup {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, [
        new AlphaNumeric("creditDebit", 1, 1, 1),
        new MoneyGroup("amount", 1, 1),
        new Dat("date", 1, 1),
        new Time("time", 0, 1)
      ], minCount, maxCount, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/segments/DIKKU.js
  var _DIKKU = class _DIKKU extends SegmentDefinition {
    constructor() {
      super(_DIKKU.Id);
      __publicField(this, "version", 2);
      __publicField(this, "elements", [
        new Identification("accountNumber", 1, 1),
        new Text("Ignore", 0, 1),
        new BalanceGroup("balance", 1, 1),
        new Text("Ignore", 0, 1),
        new Text("Ignore", 0, 1),
        new Binary("transactions", 0, 1e4, Number.MAX_SAFE_INTEGER)
      ]);
    }
  };
  __publicField(_DIKKU, "Id", "DIKKU");
  var DIKKU = _DIKKU;

  // node_modules/lib-fints/dist/dataElements/Digits.js
  var Digits = class extends DataElement {
    constructor(name, minCount = 0, maxCount = 1, digits, minVersion, maxVersion) {
      super(name, minCount, maxCount, minVersion, maxVersion);
      __publicField(this, "digits");
      this.digits = digits;
    }
    encode(value) {
      if (this.digits < 1) {
        throw Error("the number of digits in a Digits value must be greatet than zero");
      }
      if (!Number.isInteger(value) || value < 0) {
        throw Error(`the Digits value '${this.name}' must be a positive integer`);
      }
      if (String(value).length > this.digits) {
        throw Error(`the Digits value '${this.name}' must fit into the given number of digits`);
      }
      return value.toString().padStart(this.digits, "0");
    }
    decode(text) {
      return Number.parseInt(text, 10);
    }
  };

  // node_modules/lib-fints/dist/dataElements/Country.js
  var Country = class extends Digits {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, minCount, maxCount, 3, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/dataGroups/BankIdentification.js
  var BankIdentification = class extends DataGroup {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, [new Country("country", 1, 1), new AlphaNumeric("bankId", 1, 1, 30)], minCount, maxCount, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/dataGroups/Account.js
  var AccountGroup = class extends DataGroup {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, [
        new Identification("accountNumber", 1, 1),
        new Identification("subAccountId", 0, 1),
        new BankIdentification("bank", 1, 1)
      ], minCount, maxCount, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/segments/DKKKU.js
  var _DKKKU = class _DKKKU extends SegmentDefinition {
    constructor() {
      super(_DKKKU.Id);
      __publicField(this, "version", _DKKKU.Version);
      __publicField(this, "elements", [
        new AccountGroup("account", 1, 1, 1, 6),
        new Identification("accountNumber", 1, 1),
        new Identification("subAccountId", 1, 1),
        new Dat("from", 0, 1),
        new Numeric("maxEntries", 0, 1, 4),
        new AlphaNumeric("continuationMark", 0, 1, 35)
      ]);
    }
  };
  __publicField(_DKKKU, "Id", "DKKKU");
  __publicField(_DKKKU, "Version", 2);
  var DKKKU = _DKKKU;

  // node_modules/lib-fints/dist/segments/HIBPA.js
  var _HIBPA = class _HIBPA extends SegmentDefinition {
    constructor() {
      super(_HIBPA.Id);
      __publicField(this, "version", 3);
      __publicField(this, "elements", [
        new Numeric("bpdVersion", 1, 1, 3),
        new BankIdentification("bank", 1, 1),
        new AlphaNumeric("bankName", 1, 1, 60),
        new Numeric("maxNumTransactions", 1, 1, 3),
        new DataGroup("supportedLanguages", [new Numeric("lang", 1, 9, 3)], 1, 1),
        new DataGroup("supportedHbciVersions", [new Numeric("version", 1, 9, 3)], 1, 1),
        new Numeric("maxMessageSizeInKb", 0, 1, 4),
        new Numeric("minTimeoutSecs", 0, 1, 4),
        new Numeric("maxTimeoutSecs", 0, 1, 4)
      ]);
    }
  };
  __publicField(_HIBPA, "Id", "HIBPA");
  var HIBPA = _HIBPA;

  // node_modules/lib-fints/dist/dataGroups/InternationalAccount.js
  var InternationalAccountGroup = class extends DataGroup {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, [
        new AlphaNumeric("iban", 0, 1, 34),
        new AlphaNumeric("bic", 0, 1, 11),
        new Identification("accountNumber", 0, 1),
        new Identification("subAccountId", 0, 1),
        new BankIdentification("bank", 0, 1)
      ], minCount, maxCount, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/segments/HICAZ.js
  var _HICAZ = class _HICAZ extends SegmentDefinition {
    constructor() {
      super(_HICAZ.Id);
      __publicField(this, "version", _HICAZ.Version);
      __publicField(this, "elements", [
        new InternationalAccountGroup("account", 1, 1),
        new Text("camtDescriptor", 1, 1),
        // camt-Descriptor (single format used)
        new DataGroup("bookedTransactions", [new Binary("camtMessage", 1, 99)], 1, 1),
        // Booked CAMT transactions
        new DataGroup("notedTransactions", [new Binary("camtMessage", 1, 99)], 0, 1)
        // Noted CAMT transactions
      ]);
    }
  };
  __publicField(_HICAZ, "Id", "HICAZ");
  __publicField(_HICAZ, "Version", 1);
  var HICAZ = _HICAZ;

  // node_modules/lib-fints/dist/dataElements/YesNo.js
  var YesNo = class extends DataElement {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, minCount, maxCount, minVersion, maxVersion);
    }
    encode(value) {
      if (value === void 0 || value === null) {
        return "";
      }
      return value ? "J" : "N";
    }
    decode(text) {
      if (text !== "J" && text !== "N") {
        throw Error(`the YesNo value '${this.name}' must be the character J or N`);
      }
      return text === "J";
    }
  };

  // node_modules/lib-fints/dist/segments/businessTransactionParameter.js
  var BusinessTransactionParameter = class extends SegmentDefinition {
    constructor(id, paramElements, secClassMinVersion = 1) {
      super(id);
      __publicField(this, "paramElements");
      __publicField(this, "elements");
      this.paramElements = paramElements;
      this.elements = [
        new Numeric("maxTrans", 1, 1, 3),
        new Numeric("minSigs", 1, 1, 1),
        new Numeric("secClass", 1, 1, 1, secClassMinVersion),
        new DataGroup("params", paramElements, 1, 1)
      ];
    }
  };

  // node_modules/lib-fints/dist/segments/HICAZS.js
  var _HICAZS = class _HICAZS extends BusinessTransactionParameter {
    constructor() {
      super(_HICAZS.Id, [
        new Numeric("maxDays", 1, 1, 4),
        new YesNo("maxEntryCountAllowed", 1, 1),
        new YesNo("allAccountsAllowed", 1, 1),
        new AlphaNumeric("supportedCamtFormats", 1, 99)
      ]);
      __publicField(this, "version", 1);
    }
  };
  __publicField(_HICAZS, "Id", "HICAZS");
  var HICAZS = _HICAZS;

  // node_modules/lib-fints/dist/segments/HIEKA.js
  var _HIEKA = class _HIEKA extends SegmentDefinition {
    constructor() {
      super(_HIEKA.Id);
      __publicField(this, "version", _HIEKA.Version);
      __publicField(this, "elements", [
        new AlphaNumeric("format", 1, 1, 1),
        new DataGroup("timeRange", [new Dat("from", 0, 1), new Dat("to", 0, 1)], 1, 1),
        new Dat("date", 0, 1, 5),
        new Numeric("year", 0, 1, 4, 5),
        new Numeric("number", 0, 1, 5, 5),
        new Binary("booked", 1, 1),
        new AlphaNumeric("closingInfo", 0, 1, 65536),
        new AlphaNumeric("conditionsInfo", 0, 1, 65536),
        new AlphaNumeric("advertisement", 0, 1, 65536),
        new AlphaNumeric("iban", 0, 1, 34, 2),
        new AlphaNumeric("bic", 0, 1, 11, 2),
        new AlphaNumeric("name", 0, 1, 35, 2),
        new AlphaNumeric("name2", 0, 1, 35, 2),
        new AlphaNumeric("name3", 0, 1, 35, 2),
        new Binary("receipt", 0, 1)
      ]);
    }
  };
  __publicField(_HIEKA, "Id", "HIEKA");
  __publicField(_HIEKA, "Version", 5);
  var HIEKA = _HIEKA;

  // node_modules/lib-fints/dist/segments/HIEKAS.js
  var _HIEKAS = class _HIEKAS extends BusinessTransactionParameter {
    constructor() {
      super(_HIEKAS.Id, [
        new YesNo("indexAllowed", 1, 1),
        new YesNo("receiptRequired", 1, 1),
        new YesNo("maxEntryCountAllowed", 1, 1),
        new AlphaNumeric("supportedFormats", 1, 9, 1)
      ]);
      __publicField(this, "version", 5);
    }
  };
  __publicField(_HIEKAS, "Id", "HIEKAS");
  var HIEKAS = _HIEKAS;

  // node_modules/lib-fints/dist/segments/HIKAZ.js
  var _HIKAZ = class _HIKAZ extends SegmentDefinition {
    constructor() {
      super(_HIKAZ.Id);
      __publicField(this, "version", 7);
      __publicField(this, "elements", [
        new Binary("bookedTransactions", 1, 1, Number.MAX_SAFE_INTEGER),
        new Binary("notedTransactions", 0, 1, Number.MAX_SAFE_INTEGER)
      ]);
    }
  };
  __publicField(_HIKAZ, "Id", "HIKAZ");
  var HIKAZ = _HIKAZ;

  // node_modules/lib-fints/dist/segments/HIKAZS.js
  var _HIKAZS = class _HIKAZS extends BusinessTransactionParameter {
    constructor() {
      super(_HIKAZS.Id, [
        new Numeric("maxDays", 1, 1, 4),
        new YesNo("entryCountAllowed", 1, 1),
        new YesNo("allAccountsAllowed", 1, 1, 5)
      ], 6);
      __publicField(this, "version", 7);
    }
  };
  __publicField(_HIKAZS, "Id", "HIKAZS");
  var HIKAZS = _HIKAZS;

  // node_modules/lib-fints/dist/segments/HIKIM.js
  var _HIKIM = class _HIKIM extends SegmentDefinition {
    constructor() {
      super(_HIKIM.Id);
      __publicField(this, "version", 2);
      __publicField(this, "elements", [new AlphaNumeric("subject", 1, 1, 35), new Text("text", 1, 1, 2048)]);
    }
  };
  __publicField(_HIKIM, "Id", "HIKIM");
  var HIKIM = _HIKIM;

  // node_modules/lib-fints/dist/segments/HIKKU.js
  var _HIKKU = class _HIKKU extends SegmentDefinition {
    constructor() {
      super(_HIKKU.Id);
      __publicField(this, "version", 1);
      __publicField(this, "elements", [
        new Text("cardNumber", 1, 1),
        new Text("accountId", 0, 1),
        new BalanceGroup("balance", 0, 1),
        new Dat("lastStatementDate", 0, 1),
        new Dat("nextStatementDate", 0, 1),
        new Binary("entries", 0, 1e4, Number.MAX_SAFE_INTEGER)
      ]);
    }
  };
  __publicField(_HIKKU, "Id", "HIKKU");
  var HIKKU = _HIKKU;

  // node_modules/lib-fints/dist/segments/HIKKUS.js
  var _HIKKUS = class _HIKKUS extends BusinessTransactionParameter {
    constructor() {
      super(_HIKKUS.Id, [
        new Numeric("storagePeriodDays", 1, 1, 4),
        new YesNo("maxEntriesAllowed", 1, 1),
        new YesNo("dateRangeAllowed", 1, 1),
        new YesNo("accountRequired", 1, 1)
      ]);
      __publicField(this, "version", 1);
    }
  };
  __publicField(_HIKKUS, "Id", "HIKKUS");
  var HIKKUS = _HIKKUS;

  // node_modules/lib-fints/dist/segments/HIKOM.js
  var HTTPS_SERVICE = 3;
  var _HIKOM = class _HIKOM extends SegmentDefinition {
    constructor() {
      super(_HIKOM.Id);
      __publicField(this, "version", 4);
      __publicField(this, "elements", [
        new BankIdentification("bank", 1, 1),
        new Numeric("defLang", 1, 1, 3),
        new DataGroup("comParams", [
          new Numeric("service", 1, 1, 2),
          new AlphaNumeric("address", 1, 1, 512),
          new AlphaNumeric("addressExt", 0, 1, 512),
          new AlphaNumeric("filter", 0, 1, 3),
          new Numeric("filterVer", 0, 1, 3)
        ], 1, 9)
      ]);
    }
  };
  __publicField(_HIKOM, "Id", "HIKOM");
  var HIKOM = _HIKOM;

  // node_modules/lib-fints/dist/segments/HIPINS.js
  var _HIPINS = class _HIPINS extends BusinessTransactionParameter {
    constructor() {
      super(_HIPINS.Id, [
        new Numeric("minPinLen", 0, 1, 2),
        new Numeric("maxPinLen", 0, 1, 2),
        new Numeric("maxTanLen", 0, 1, 2),
        new AlphaNumeric("textUserId", 0, 1, 30),
        new AlphaNumeric("textCustomerId", 0, 1, 30),
        new DataGroup("transactions", [new AlphaNumeric("transId", 1, 1, 6), new YesNo("tanRequired", 1, 1)], 0, 999)
      ]);
      __publicField(this, "version", 1);
    }
  };
  __publicField(_HIPINS, "Id", "HIPINS");
  var HIPINS = _HIPINS;

  // node_modules/lib-fints/dist/segments/HIRMG.js
  var _HIRMG = class _HIRMG extends SegmentDefinition {
    constructor() {
      super(_HIRMG.Id);
      __publicField(this, "version", _HIRMG.Version);
      __publicField(this, "elements", [
        new DataGroup("answers", [
          new Digits("code", 1, 1, 4),
          new AlphaNumeric("refElement", 0, 1, 7),
          new AlphaNumeric("text", 1, 1, 80),
          new AlphaNumeric("params", 0, 10, 35)
        ], 1, 99)
      ]);
    }
  };
  __publicField(_HIRMG, "Id", "HIRMG");
  __publicField(_HIRMG, "Version", 2);
  var HIRMG = _HIRMG;

  // node_modules/lib-fints/dist/segments/HIRMS.js
  var _HIRMS = class _HIRMS extends SegmentDefinition {
    constructor() {
      super(_HIRMS.Id);
      __publicField(this, "version", _HIRMS.Version);
      __publicField(this, "elements", [
        new DataGroup("answers", [
          new Digits("code", 1, 1, 4),
          new AlphaNumeric("refElement", 0, 1, 7),
          new AlphaNumeric("text", 1, 1, 80),
          new AlphaNumeric("params", 0, 10, 35)
        ], 1, 99)
      ]);
    }
  };
  __publicField(_HIRMS, "Id", "HIRMS");
  __publicField(_HIRMS, "Version", 2);
  var HIRMS = _HIRMS;

  // node_modules/lib-fints/dist/dataGroups/TimeStamp.js
  var TimeStampGroup = class extends DataGroup {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, [new Dat("date", 1, 1), new Time("time", 0, 1)], minCount, maxCount, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/segments/HISAL.js
  var _HISAL = class _HISAL extends SegmentDefinition {
    constructor() {
      super(_HISAL.Id);
      __publicField(this, "version", 8);
      __publicField(this, "elements", [
        new AccountGroup("account", 1, 1, 1, 6),
        new InternationalAccountGroup("account", 1, 1, 7),
        new AlphaNumeric("product", 1, 1, 30),
        new Currency("currency", 1, 1),
        new BalanceGroup("balance", 1, 1),
        new BalanceGroup("notedBalance", 0, 1),
        new MoneyGroup("creditLimit", 0, 1),
        new MoneyGroup("availableAmount", 0, 1),
        new MoneyGroup("usedAmount", 0, 1),
        new MoneyGroup("overDraft", 0, 1, 6),
        new TimeStampGroup("timestamp", 0, 1),
        new Dat("dueDate", 0, 1),
        new MoneyGroup("seizable", 0, 1, 8)
      ]);
    }
  };
  __publicField(_HISAL, "Id", "HISAL");
  var HISAL = _HISAL;

  // node_modules/lib-fints/dist/dataGroups/SepaAccount.js
  var SepaAccountGroup = class extends DataGroup {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, [
        new YesNo("isSepaAccount", 1, 1),
        new AlphaNumeric("iban", 0, 1, 34),
        new AlphaNumeric("bic", 0, 1, 11),
        new Identification("accountNumber", 1, 1),
        new Identification("subAccountId", 0, 1),
        new BankIdentification("bank", 1, 1)
      ], minCount, maxCount, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/segments/HISPA.js
  var _HISPA = class _HISPA extends SegmentDefinition {
    constructor() {
      super(_HISPA.Id);
      __publicField(this, "version", 3);
      __publicField(this, "elements", [new SepaAccountGroup("sepaAccounts", 0, 999)]);
    }
  };
  __publicField(_HISPA, "Id", "HISPA");
  var HISPA = _HISPA;

  // node_modules/lib-fints/dist/segments/HISPAS.js
  var _HISPAS = class _HISPAS extends BusinessTransactionParameter {
    constructor() {
      super(_HISPAS.Id, [
        new YesNo("individualAccountRetrievalAllowed", 1, 1),
        new YesNo("nationalAccountAllowed", 1, 1),
        new YesNo("structuredPurposeAllowed", 1, 1),
        new YesNo("maxEntriesAllowed", 1, 1, 2),
        // version 2+
        new Numeric("reservedPurposePositions", 1, 1, 2, 3),
        // version 3+
        new AlphaNumeric("supportedSepaFormats", 0, 99, 256)
        // optional, up to 99 entries
      ], 1);
      __publicField(this, "version", 3);
    }
  };
  __publicField(_HISPAS, "Id", "HISPAS");
  var HISPAS = _HISPAS;

  // node_modules/lib-fints/dist/segments/HISYN.js
  var _HISYN = class _HISYN extends SegmentDefinition {
    constructor() {
      super(_HISYN.Id);
      __publicField(this, "version", 4);
      __publicField(this, "elements", [
        new Identification("systemId", 0, 1),
        new Numeric("msgNr", 0, 1, 4),
        new Numeric("secRefNrKey", 0, 1, 16),
        new Numeric("secRefNrSignature", 0, 1, 16)
      ]);
    }
  };
  __publicField(_HISYN, "Id", "HISYN");
  var HISYN = _HISYN;

  // node_modules/lib-fints/dist/segments/HITAB.js
  var _HITAB = class _HITAB extends SegmentDefinition {
    constructor() {
      super(_HITAB.Id);
      __publicField(this, "version", 5);
      __publicField(this, "elements", [
        new Numeric("tanUsage", 1, 1, 1),
        new DataGroup("mediaList", [
          new AlphaNumeric("class", 1, 1, 1),
          new Numeric("status", 1, 1, 1),
          new Numeric("secFunc", 0, 1, 3, 5),
          new Identification("cardNumber", 0, 1),
          new Identification("followUpCardNumber", 0, 1),
          new Numeric("cardType", 0, 1, 2),
          new AccountGroup("account", 0, 1),
          new Dat("validFrom", 0, 1),
          new Dat("validTo", 0, 1),
          new AlphaNumeric("tanListNumber", 0, 1, 20),
          new AlphaNumeric("name", 0, 1, 32),
          new AlphaNumeric("mobilePhoneNumberObfuscated", 0, 1, 32),
          new AlphaNumeric("mobilePhoneNumber", 0, 1, 32),
          new InternationalAccountGroup("smsAccount", 0, 1),
          new Numeric("availableTanCount", 0, 1, 3),
          new Dat("lastUseDate", 0, 1),
          new Dat("activationDate", 0, 1)
        ], 0, 99)
      ]);
    }
  };
  __publicField(_HITAB, "Id", "HITAB");
  var HITAB = _HITAB;

  // node_modules/lib-fints/dist/segments/HITAN.js
  var _HITAN = class _HITAN extends SegmentDefinition {
    constructor() {
      super(_HITAN.Id);
      __publicField(this, "version", 7);
      __publicField(this, "elements", [
        new AlphaNumeric("tanProcess", 1, 1, 1),
        new Binary("orderHash", 0, 1, 256),
        new AlphaNumeric("orderReference", 0, 1, 35),
        new AlphaNumeric("challenge", 0, 1, 2048),
        new Binary("challengeHhdUc", 0, 1, 128),
        new DataGroup("challengeValidUntil", [new Dat("date", 1, 1), new Time("time", 1, 1)], 0, 1),
        new AlphaNumeric("tanMedia", 0, 1, 32)
      ]);
    }
  };
  __publicField(_HITAN, "Id", "HITAN");
  var HITAN = _HITAN;

  // node_modules/lib-fints/dist/segments/HITANS.js
  var _HITANS = class _HITANS extends BusinessTransactionParameter {
    constructor() {
      super(_HITANS.Id, [
        new YesNo("oneStepAllowed", 1, 1),
        new YesNo("multipleTansactions", 1, 1),
        new Numeric("hashMethod", 1, 1, 1),
        new Numeric("secProfile", 1, 1, 1, 1, 1),
        new DataGroup("tanMethods", [
          new Numeric("secFunc", 1, 1, 3, 1),
          new Numeric("tanProcess", 1, 1, 1, 1),
          new Identification("methodId", 1, 1, 1),
          new AlphaNumeric("zkaMethod", 0, 1, 32, 4),
          new AlphaNumeric("zkaVersion", 0, 1, 10, 4),
          new AlphaNumeric("methodName", 1, 1, 30, 1),
          new Numeric("tanMaxLen", 0, 1, 2, 1),
          new Numeric("format", 0, 1, 1, 1),
          new AlphaNumeric("challengeText", 1, 1, 30, 1),
          new Numeric("maxChallengeLen", 1, 1, 4, 1),
          new Numeric("supportedActiveTanLists", 0, 1, 1, 1, 5),
          new YesNo("multipleTans", 1, 1, 1),
          new YesNo("tanDelayedAllowed", 1, 1, 1, 1),
          new Numeric("tanDialogOptions", 1, 1, 1, 2),
          new Numeric("tanListNrRequired", 1, 1, 1, 2, 5),
          new YesNo("cancellation", 1, 1, 2),
          new Numeric("smsAccountRequired", 1, 1, 1, 4),
          new Numeric("customerAccountRequired", 1, 1, 1, 5),
          new YesNo("challengeClass", 1, 1, 2),
          new YesNo("challengeAmountRequired", 1, 1, 2, 4),
          new YesNo("challengeStructured", 1, 1, 4),
          new AlphaNumeric("initMode", 1, 1, 2, 3),
          new Numeric("tanMediaRequired", 1, 1, 1, 3),
          new YesNo("hdducRequired", 1, 1, 6),
          new Numeric("activeTanMedia", 0, 1, 1, 3),
          new Numeric("decoupledMaxStatusRequests", 0, 1, 3, 7),
          new Numeric("decoupledWaitBeforeFirstStatusRequest", 0, 1, 3, 7),
          new Numeric("decoupledWaitBetweenStatusRequests", 0, 1, 3, 7),
          new YesNo("decoupledManualConfirmationAllowed", 0, 1, 7),
          new YesNo("decoupledAutoConfirmationAllowed", 0, 1, 7)
        ], 1, 98)
      ]);
      __publicField(this, "version", 7);
    }
  };
  __publicField(_HITANS, "Id", "HITANS");
  var HITANS = _HITANS;

  // node_modules/lib-fints/dist/segments/HIUPA.js
  var _HIUPA = class _HIUPA extends SegmentDefinition {
    constructor() {
      super(_HIUPA.Id);
      __publicField(this, "version", 4);
      __publicField(this, "elements", [
        new Identification("internalUserId", 1, 1),
        new Numeric("updVersion", 1, 1, 3),
        new Numeric("updUsage", 1, 1, 1),
        new AlphaNumeric("userName", 0, 1, 35),
        new AlphaNumeric("extension", 0, 1, 2048)
      ]);
    }
  };
  __publicField(_HIUPA, "Id", "HIUPA");
  var HIUPA = _HIUPA;

  // node_modules/lib-fints/dist/segments/HIUPD.js
  var _HIUPD = class _HIUPD extends SegmentDefinition {
    constructor() {
      super(_HIUPD.Id);
      __publicField(this, "version", 6);
      __publicField(this, "elements", [
        new AccountGroup("account", 0, 1),
        new AlphaNumeric("iban", 0, 1, 34),
        new Identification("customerId", 1, 1),
        new Numeric("accountType", 0, 1, 2),
        new Currency("currency", 0, 1),
        new AlphaNumeric("accountHolder1", 1, 1, 27),
        new AlphaNumeric("accountHolder2", 0, 1, 27),
        new AlphaNumeric("accountProduct", 0, 1, 30),
        new DataGroup("accountLimit", [
          new AlphaNumeric("limitType", 1, 1, 1),
          new MoneyGroup("limitAmount", 0, 1),
          new Numeric("limitDays", 0, 1, 3)
        ], 0, 1),
        new DataGroup("allowedTransactions", [
          new AlphaNumeric("transId", 1, 1, 6),
          new Numeric("numSignatures", 1, 1, 2),
          new AlphaNumeric("limitType", 0, 1, 1),
          new MoneyGroup("limitAmount", 0, 1),
          new Numeric("limitDays", 0, 1, 3)
        ], 0, 999),
        new AlphaNumeric("accountExtension", 0, 1, 2048)
      ]);
    }
  };
  __publicField(_HIUPD, "Id", "HIUPD");
  var HIUPD = _HIUPD;

  // node_modules/lib-fints/dist/segments/HIWPD.js
  var _HIWPD = class _HIWPD extends SegmentDefinition {
    constructor() {
      super(_HIWPD.Id);
      __publicField(this, "version", _HIWPD.Version);
      __publicField(this, "elements", [new Binary("portfolioStatement", 1, 1)]);
    }
  };
  __publicField(_HIWPD, "Id", "HIWPD");
  __publicField(_HIWPD, "Version", 6);
  var HIWPD = _HIWPD;

  // node_modules/lib-fints/dist/segments/HKCAZ.js
  var _HKCAZ = class _HKCAZ extends SegmentDefinition {
    constructor() {
      super(_HKCAZ.Id);
      __publicField(this, "version", _HKCAZ.Version);
      __publicField(this, "elements", [
        new InternationalAccountGroup("account", 1, 1),
        new DataGroup("acceptedCamtFormats", [new Text("camtFormat", 1, 99)], 1, 1),
        // Support multiple camt-formats
        new YesNo("allAccounts", 1, 1),
        new Dat("from", 0, 1),
        new Dat("to", 0, 1),
        new Numeric("maxEntries", 0, 1, 4),
        new AlphaNumeric("continuationMark", 0, 1, 35)
      ]);
    }
  };
  __publicField(_HKCAZ, "Id", "HKCAZ");
  __publicField(_HKCAZ, "Version", 1);
  var HKCAZ = _HKCAZ;

  // node_modules/lib-fints/dist/segments/HKEKA.js
  var StatementFormat;
  (function(StatementFormat2) {
    StatementFormat2["MT940"] = "1";
    StatementFormat2["ISO8583"] = "2";
    StatementFormat2["PDF"] = "3";
  })(StatementFormat || (StatementFormat = {}));
  var _HKEKA = class _HKEKA extends SegmentDefinition {
    constructor() {
      super(_HKEKA.Id);
      __publicField(this, "version", _HKEKA.Version);
      __publicField(this, "elements", [
        new AccountGroup("account", 1, 1, 1, 3),
        new InternationalAccountGroup("account", 1, 1, 4),
        new AlphaNumeric("statementFormat", 0, 1, 1),
        new Numeric("statementNumber", 0, 1, 5),
        new Numeric("statementYear", 0, 1, 4, 3),
        new Numeric("maxEntries", 0, 1, 4),
        new AlphaNumeric("offset", 0, 1, 35)
      ]);
    }
  };
  __publicField(_HKEKA, "Id", "HKEKA");
  __publicField(_HKEKA, "Version", 5);
  var HKEKA = _HKEKA;

  // node_modules/lib-fints/dist/segments/HKEND.js
  var _HKEND = class _HKEND extends SegmentDefinition {
    constructor() {
      super(_HKEND.Id);
      __publicField(this, "version", _HKEND.Version);
      __publicField(this, "elements", [new Identification("dialogId", 1, 1)]);
    }
  };
  __publicField(_HKEND, "Id", "HKEND");
  __publicField(_HKEND, "Version", 1);
  var HKEND = _HKEND;

  // node_modules/lib-fints/dist/segments/HKIDN.js
  var _HKIDN = class _HKIDN extends SegmentDefinition {
    constructor() {
      super(_HKIDN.Id);
      __publicField(this, "version", _HKIDN.Version);
      __publicField(this, "elements", [
        new BankIdentification("bank", 1, 1),
        new Identification("customerId", 1, 1),
        new Identification("systemId", 1, 1),
        new Numeric("systemIdRequired", 1, 1, 1)
      ]);
    }
  };
  __publicField(_HKIDN, "Id", "HKIDN");
  __publicField(_HKIDN, "Version", 2);
  var HKIDN = _HKIDN;

  // node_modules/lib-fints/dist/segments/HKKAZ.js
  var _HKKAZ = class _HKKAZ extends SegmentDefinition {
    constructor() {
      super(_HKKAZ.Id);
      __publicField(this, "version", _HKKAZ.Version);
      __publicField(this, "elements", [
        new AccountGroup("account", 1, 1, 1, 6),
        new InternationalAccountGroup("account", 1, 1, 7),
        new YesNo("allAccounts", 1, 1),
        new Dat("from", 0, 1),
        new Dat("to", 0, 1),
        new Numeric("maxEntries", 0, 1, 4),
        new AlphaNumeric("continuationMark", 0, 1, 35)
      ]);
    }
  };
  __publicField(_HKKAZ, "Id", "HKKAZ");
  __publicField(_HKKAZ, "Version", 7);
  var HKKAZ = _HKKAZ;

  // node_modules/lib-fints/dist/segments/HKKKU.js
  var _HKKKU = class _HKKKU extends SegmentDefinition {
    constructor() {
      super(_HKKKU.Id);
      __publicField(this, "version", _HKKKU.Version);
      __publicField(this, "elements", [
        new InternationalAccountGroup("account", 0, 1),
        new Identification("cardNumber", 1, 1),
        new Identification("subAccountId", 0, 1),
        new Dat("from", 0, 1),
        new Dat("to", 0, 1),
        new Numeric("maxEntries", 0, 1, 4),
        new AlphaNumeric("continuationMark", 0, 1, 35)
      ]);
    }
  };
  __publicField(_HKKKU, "Id", "HKKKU");
  __publicField(_HKKKU, "Version", 1);
  var HKKKU = _HKKKU;

  // node_modules/lib-fints/dist/segments/HKSAL.js
  var _HKSAL = class _HKSAL extends SegmentDefinition {
    constructor() {
      super(_HKSAL.Id);
      __publicField(this, "version", _HKSAL.Version);
      __publicField(this, "elements", [
        new AccountGroup("account", 1, 1, 1, 6),
        new InternationalAccountGroup("account", 1, 1, 7),
        new YesNo("allAccounts", 1, 1),
        new Numeric("maxEntries", 0, 1, 4),
        new AlphaNumeric("continuationMark", 0, 1, 35)
      ]);
    }
  };
  __publicField(_HKSAL, "Id", "HKSAL");
  __publicField(_HKSAL, "Version", 8);
  var HKSAL = _HKSAL;

  // node_modules/lib-fints/dist/segments/HKSPA.js
  var _HKSPA = class _HKSPA extends SegmentDefinition {
    constructor() {
      super(_HKSPA.Id);
      __publicField(this, "version", _HKSPA.Version);
      __publicField(this, "elements", [
        new AccountGroup("accounts", 0, 999),
        new Numeric("maxEntries", 0, 1, 4, 2),
        new AlphaNumeric("continuationMark", 0, 1, 35, 2)
      ]);
    }
  };
  __publicField(_HKSPA, "Id", "HKSPA");
  __publicField(_HKSPA, "Version", 3);
  var HKSPA = _HKSPA;

  // node_modules/lib-fints/dist/segments/HKSYN.js
  var _HKSYN = class _HKSYN extends SegmentDefinition {
    constructor() {
      super(_HKSYN.Id);
      __publicField(this, "version", _HKSYN.Version);
      __publicField(this, "elements", [new Numeric("mode", 1, 1, 1)]);
    }
  };
  __publicField(_HKSYN, "Id", "HKSYN");
  __publicField(_HKSYN, "Version", 3);
  var HKSYN = _HKSYN;

  // node_modules/lib-fints/dist/segments/HKTAB.js
  var _HKTAB = class _HKTAB extends SegmentDefinition {
    constructor() {
      super(_HKTAB.Id);
      __publicField(this, "version", _HKTAB.Version);
      __publicField(this, "elements", [new Numeric("mediaType", 1, 1, 1), new AlphaNumeric("mediaClass", 1, 1, 1)]);
    }
  };
  __publicField(_HKTAB, "Id", "HKTAB");
  __publicField(_HKTAB, "Version", 5);
  var HKTAB = _HKTAB;

  // node_modules/lib-fints/dist/segments/HKTAN.js
  var _HKTAN = class _HKTAN extends SegmentDefinition {
    constructor() {
      super(_HKTAN.Id);
      __publicField(this, "version", _HKTAN.Version);
      __publicField(this, "elements", [
        new AlphaNumeric("tanProcess", 1, 1, 1),
        new AlphaNumeric("segId", 0, 1, 6),
        new InternationalAccountGroup("customerAccount", 0, 1),
        new Binary("orderHash", 0, 1, 256),
        new AlphaNumeric("orderRef", 0, 1, 35),
        new YesNo("nextTan", 0, 1),
        new YesNo("cancelOrder", 0, 1),
        new InternationalAccountGroup("smsAccount", 0, 1),
        new Numeric("challengeClass", 0, 1, 2),
        new DataGroup("challengeClassParam", [new AlphaNumeric("param", 0, 1, 999)], 0, 1),
        new AlphaNumeric("tanMedia", 0, 1, 32),
        new DataGroup("hhducResponse", [
          new AlphaNumeric("atc", 1, 1, 5),
          new Binary("appCryptoAc", 1, 1, 256),
          new Binary("efIdData", 1, 1, 256),
          new Binary("cvr", 1, 1, 256),
          new Binary("chipTanVersion", 1, 1, 256)
        ], 0, 1)
      ]);
    }
  };
  __publicField(_HKTAN, "Id", "HKTAN");
  __publicField(_HKTAN, "Version", 7);
  var HKTAN = _HKTAN;

  // node_modules/lib-fints/dist/segments/HKVVB.js
  var _HKVVB = class _HKVVB extends SegmentDefinition {
    constructor() {
      super(_HKVVB.Id);
      __publicField(this, "version", _HKVVB.Version);
      __publicField(this, "elements", [
        new Numeric("bpdVersion", 1, 1, 3),
        new Numeric("updVersion", 1, 1, 3),
        new Numeric("dialogLanguage", 1, 1),
        new AlphaNumeric("productId", 1, 1, 25),
        new AlphaNumeric("productVersion", 1, 1, 5)
      ]);
    }
  };
  __publicField(_HKVVB, "Id", "HKVVB");
  __publicField(_HKVVB, "Version", 3);
  var HKVVB = _HKVVB;

  // node_modules/lib-fints/dist/segments/HKWPD.js
  var _HKWPD = class _HKWPD extends SegmentDefinition {
    constructor() {
      super(_HKWPD.Id);
      __publicField(this, "version", _HKWPD.Version);
      __publicField(this, "elements", [
        new AccountGroup("depot", 1, 1),
        new AlphaNumeric("currency", 0, 1, 3),
        new AlphaNumeric("priceQuality", 0, 1, 1),
        new Numeric("maxEntries", 0, 1, 4),
        new AlphaNumeric("paginationMarker", 0, 1, 35)
      ]);
    }
  };
  __publicField(_HKWPD, "Id", "HKWPD");
  __publicField(_HKWPD, "Version", 6);
  var HKWPD = _HKWPD;

  // node_modules/lib-fints/dist/dataGroups/RefMessage.js
  var RefMessageGroup = class extends DataGroup {
    constructor(name, minCount = 0, maxCount = 1, minVersion, maxVersion) {
      super(name, [new Identification("dialogId", 1, 1), new Numeric("msgNr", 1, 1, 4)], minCount, maxCount, minVersion, maxVersion);
    }
  };

  // node_modules/lib-fints/dist/segments/HNHBK.js
  var _HNHBK = class _HNHBK extends SegmentDefinition {
    constructor() {
      super(_HNHBK.Id);
      __publicField(this, "version", _HNHBK.Version);
      __publicField(this, "elements", [
        new Digits("messageLength", 1, 1, 12),
        new Numeric("hbciVersion", 1, 1, 3),
        new Identification("dialogId", 1, 1),
        new Numeric("msgNr", 1, 1, 4),
        new RefMessageGroup("refMsg", 0, 1)
      ]);
    }
  };
  __publicField(_HNHBK, "Id", "HNHBK");
  __publicField(_HNHBK, "Version", 3);
  var HNHBK = _HNHBK;

  // node_modules/lib-fints/dist/segments/HNHBS.js
  var _HNHBS = class _HNHBS extends SegmentDefinition {
    constructor() {
      super(_HNHBS.Id);
      __publicField(this, "version", _HNHBS.Version);
      __publicField(this, "elements", [new Numeric("msgNr", 1, 1, 4)]);
    }
  };
  __publicField(_HNHBS, "Id", "HNHBS");
  __publicField(_HNHBS, "Version", 1);
  var HNHBS = _HNHBS;

  // node_modules/lib-fints/dist/segments/HNSHA.js
  var _HNSHA = class _HNSHA extends SegmentDefinition {
    constructor() {
      super(_HNSHA.Id);
      __publicField(this, "version", _HNSHA.Version);
      __publicField(this, "elements", [
        new AlphaNumeric("secControlRef", 1, 1, 14),
        new Binary("valResult", 0, 1, 512),
        new DataGroup("customSignature", [new AlphaNumeric("pin", 1, 1), new AlphaNumeric("tan", 0, 1)], 0, 1)
      ]);
    }
  };
  __publicField(_HNSHA, "Id", "HNSHA");
  __publicField(_HNSHA, "Version", 2);
  var HNSHA = _HNSHA;

  // node_modules/lib-fints/dist/segments/HNSHK.js
  var _HNSHK = class _HNSHK extends SegmentDefinition {
    constructor() {
      super(_HNSHK.Id);
      __publicField(this, "version", _HNSHK.Version);
      __publicField(this, "elements", [
        new DataGroup("secProfile", [new AlphaNumeric("secMethod", 1, 1, 3), new Numeric("secVersion", 1, 1, 3)], 1, 1),
        new Numeric("secFunc", 1, 1, 3),
        new AlphaNumeric("secControlRef", 1, 1, 14),
        new Numeric("secArea", 1, 1, 3),
        new Numeric("secRole", 1, 1, 3),
        new DataGroup("secId", [
          new Numeric("partyType", 1, 1, 3),
          new Binary("cid", 0, 1, 256),
          new Identification("partyId", 0, 1)
        ], 1, 1),
        new Numeric("secRefNum", 1, 1, 16),
        new DataGroup("dateTime", [new Numeric("type", 1, 1, 3), new Dat("date", 0, 1), new Time("time", 0, 1)], 1, 1),
        new DataGroup("hash", [
          new Numeric("use", 1, 1, 3),
          new Numeric("algorithm", 1, 1, 3),
          new Numeric("paramName", 1, 1, 3),
          new Binary("paramValue", 0, 1, 512)
        ], 1, 1),
        new DataGroup("signature", [
          new Numeric("use", 1, 1, 3),
          new Numeric("algorithm", 1, 1, 3),
          new Numeric("mode", 1, 1, 3)
        ], 1, 1),
        new DataGroup("key", [
          new BankIdentification("bank", 1, 1),
          new Identification("userId", 1, 1),
          new AlphaNumeric("keyType", 1, 1, 1),
          new Numeric("keyNr", 1, 1, 3),
          new Numeric("keyVersion", 1, 1, 3)
        ], 1, 1),
        new DataGroup("cert", [new Numeric("type", 1, 1, 3), new Text("content", 1, 1, 4096)], 0, 1)
      ]);
    }
  };
  __publicField(_HNSHK, "Id", "HNSHK");
  __publicField(_HNSHK, "Version", 4);
  var HNSHK = _HNSHK;

  // node_modules/lib-fints/dist/segments/HNVSD.js
  var _HNVSD = class _HNVSD extends SegmentDefinition {
    constructor() {
      super(_HNVSD.Id);
      __publicField(this, "version", 1);
      __publicField(this, "elements", [new Binary("encryptedData", 1, 1)]);
    }
  };
  __publicField(_HNVSD, "Id", "HNVSD");
  __publicField(_HNVSD, "Version", 1);
  var HNVSD = _HNVSD;

  // node_modules/lib-fints/dist/segments/HNVSK.js
  var _HNVSK = class _HNVSK extends SegmentDefinition {
    constructor() {
      super(_HNVSK.Id);
      __publicField(this, "version", 3);
      __publicField(this, "elements", [
        new DataGroup("secProfile", [new AlphaNumeric("secMethod", 1, 1, 3), new Numeric("secVersion", 1, 1, 3)], 1, 1),
        new Numeric("secFunc", 1, 1, 3),
        new Numeric("secRole", 1, 1, 3),
        new DataGroup("secId", [
          new Numeric("partyType", 1, 1, 3),
          new Binary("cid", 0, 1, 256),
          new Identification("partyID", 0, 1)
        ], 1, 1),
        new DataGroup("dateTime", [new Numeric("type", 1, 1, 3), new Dat("date", 0, 1), new Time("time", 0, 1)], 1, 1),
        new DataGroup("encryption", [
          new Numeric("use", 1, 1, 3),
          new Numeric("mode", 1, 1, 3),
          new Numeric("algorithm", 1, 1, 3),
          new Binary("keyParamValue", 1, 1, 512),
          new Numeric("keyParamName", 1, 1, 3),
          new Numeric("initParamName", 1, 1, 3),
          new Binary("initParamValue", 0, 1, 512)
        ], 1, 1),
        new DataGroup("key", [
          new BankIdentification("bank", 1, 1),
          new Identification("userId", 1, 1),
          new AlphaNumeric("keyType", 1, 1, 1),
          new Numeric("keyNr", 1, 1, 3),
          new Numeric("keyVersion", 1, 1, 3)
        ], 1, 1),
        new Numeric("compressMethod", 1, 1, 3),
        new DataGroup("certificate", [new Numeric("type", 1, 1, 3), new Binary("content", 1, 1, 4096)], 0, 1)
      ]);
    }
    setSegmentNumber(_segmentNumber) {
      return 0;
    }
  };
  __publicField(_HNVSK, "Id", "HNVSK");
  __publicField(_HNVSK, "Version", 3);
  var HNVSK = _HNVSK;

  // node_modules/lib-fints/dist/segments/registry.js
  var registry = /* @__PURE__ */ new Map();
  function registerSegments() {
    registerSegmentDefinition(new HNHBK());
    registerSegmentDefinition(new HNHBS());
    registerSegmentDefinition(new HNVSK());
    registerSegmentDefinition(new HNVSD());
    registerSegmentDefinition(new HNSHK());
    registerSegmentDefinition(new HNSHA());
    registerSegmentDefinition(new HKIDN());
    registerSegmentDefinition(new HKVVB());
    registerSegmentDefinition(new HKSYN());
    registerSegmentDefinition(new HKTAN());
    registerSegmentDefinition(new HKTAB());
    registerSegmentDefinition(new HIRMG());
    registerSegmentDefinition(new HIRMS());
    registerSegmentDefinition(new HIBPA());
    registerSegmentDefinition(new HIKOM());
    registerSegmentDefinition(new HIKIM());
    registerSegmentDefinition(new HISYN());
    registerSegmentDefinition(new HITAB());
    registerSegmentDefinition(new HIPINS());
    registerSegmentDefinition(new HITAN());
    registerSegmentDefinition(new HITANS());
    registerSegmentDefinition(new HIUPA());
    registerSegmentDefinition(new HIUPD());
    registerSegmentDefinition(new HKEND());
    registerSegmentDefinition(new HKSAL());
    registerSegmentDefinition(new HISAL());
    registerSegmentDefinition(new HKKAZ());
    registerSegmentDefinition(new DKKKU());
    registerSegmentDefinition(new DIKKU());
    registerSegmentDefinition(new HKKKU());
    registerSegmentDefinition(new HIKKU());
    registerSegmentDefinition(new HIKKUS());
    registerSegmentDefinition(new HIKAZ());
    registerSegmentDefinition(new HIKAZS());
    registerSegmentDefinition(new HKCAZ());
    registerSegmentDefinition(new HICAZ());
    registerSegmentDefinition(new HICAZS());
    registerSegmentDefinition(new HKEKA());
    registerSegmentDefinition(new HIEKA());
    registerSegmentDefinition(new HIEKAS());
    registerSegmentDefinition(new HKWPD());
    registerSegmentDefinition(new HIWPD());
    registerSegmentDefinition(new HKWPD());
    registerSegmentDefinition(new HIWPD());
    registerSegmentDefinition(new HKSPA());
    registerSegmentDefinition(new HISPA());
    registerSegmentDefinition(new HISPAS());
    registerSegmentDefinition(new UNKNOW());
    registerSegmentDefinition(new PARTED());
  }
  function getSegmentDefinition(id) {
    return registry.get(id);
  }
  function registerSegmentDefinition(definition) {
    registry.set(definition.id, definition);
  }

  // node_modules/lib-fints/dist/bankAccount.js
  var AccountType;
  (function(AccountType2) {
    AccountType2["CheckingAccount"] = "CheckingAccount";
    AccountType2["SavingsAccount"] = "SavingsAccount";
    AccountType2["FixedDepositAccount"] = "FixedDepositAccount";
    AccountType2["SecuritiesAccount"] = "SecuritiesAccount";
    AccountType2["LoanMortgageAccount"] = "LoanMortgageAccount";
    AccountType2["CreditCardAccount"] = "CreditCardAccount";
    AccountType2["InvestmentCompanyFund"] = "InvestmentCompanyFund";
    AccountType2["HomeSavingsContract"] = "HomeSavingsContract";
    AccountType2["InsurancePolicy"] = "InsurancePolicy";
    AccountType2["Miscellaneous"] = "Miscellaneous";
  })(AccountType || (AccountType = {}));
  function describeAccount(account) {
    if (typeof account === "string")
      return account;
    return account.subAccountId ? `${account.accountNumber} (${account.subAccountId})` : account.accountNumber;
  }
  function finTsAccountTypeToEnum(accountType) {
    if (accountType >= 1 && accountType <= 9)
      return AccountType.CheckingAccount;
    if (accountType >= 10 && accountType <= 19)
      return AccountType.SavingsAccount;
    if (accountType >= 20 && accountType <= 29)
      return AccountType.FixedDepositAccount;
    if (accountType >= 30 && accountType <= 39)
      return AccountType.SecuritiesAccount;
    if (accountType >= 40 && accountType <= 49)
      return AccountType.LoanMortgageAccount;
    if (accountType >= 50 && accountType <= 59)
      return AccountType.CreditCardAccount;
    if (accountType >= 60 && accountType <= 69)
      return AccountType.InvestmentCompanyFund;
    if (accountType >= 70 && accountType <= 79)
      return AccountType.HomeSavingsContract;
    if (accountType >= 80 && accountType <= 89)
      return AccountType.InsurancePolicy;
    return AccountType.Miscellaneous;
  }

  // node_modules/lib-fints/dist/bankCommunicationError.js
  var BankCommunicationError = class extends Error {
    constructor(message, options) {
      super(message, options);
      this.name = "BankCommunicationError";
    }
  };

  // node_modules/lib-fints/dist/config.js
  var FinTSConfig = class _FinTSConfig {
    constructor(productId, productVersion, url, bankIdentification, userId, pin, bankingInformation, tanMethodId, tanMediaName, customerId, country = 280) {
      __publicField(this, "productId");
      __publicField(this, "productVersion");
      __publicField(this, "url");
      __publicField(this, "bankIdentification");
      __publicField(this, "userId");
      __publicField(this, "pin");
      __publicField(this, "tanMethodId");
      __publicField(this, "tanMediaName");
      __publicField(this, "customerId");
      __publicField(this, "country");
      __publicField(this, "bankingInformation");
      __publicField(this, "debugEnabled", false);
      /**
       * Whether to use the HTTPS address the bank lists in its communication parameters (HIKOM) for
       * later dialogs. Off by default: every dialog sends the PIN to the banking URL, so it stays the
       * URL you configured unless you opt in. Only an entry for HTTPS (service type 3) is used.
       */
      __publicField(this, "followBankEndpoint", false);
      this.productId = productId;
      this.productVersion = productVersion;
      this.url = url;
      this.bankIdentification = bankIdentification;
      this.userId = userId;
      this.pin = pin;
      this.tanMethodId = tanMethodId;
      this.tanMediaName = tanMediaName;
      this.customerId = customerId;
      this.country = country;
      if (!productId) {
        throw Error("productId needs to be provided in configuration");
      }
      if (!bankingInformation) {
        this.bankingInformation = {
          systemId: "0",
          bankMessages: []
        };
      } else {
        this.bankingInformation = bankingInformation;
      }
      if (!this.bankingUrl) {
        throw Error("bank URL needs to be provided in configuration");
      }
      if (!this.countryCode) {
        throw Error("countryCode needs to be provided in configuration");
      }
      if (!this.bankId) {
        throw Error("bank ID (BLZ) needs to be provided in configuration");
      }
      if (tanMethodId) {
        this.selectTanMethod(tanMethodId);
      }
      if (tanMediaName) {
        this.selectTanMedia(tanMediaName);
      }
    }
    /**
     * Factory method to create a configuration for the first time use i.e. no previous banking information is available
     * @param productId The product ID obtained by registering with ZKA, see https://www.hbci-zka.de/register/prod_register.htm
     * @param productVersion The version of your end product
     * @param url The banks FinTS endpoint URL
     * @param bankId The bank ID (BLZ)
     * @param userId The user ID
     * @param pin The PIN to authenticate the user
     * @param customerId An optional customer ID when this is not the same as the user ID
     * @param countryCode The country code of the bank, defaults to 280 (Germany)
     * @returns a FinTS configuration
     */
    static forFirstTimeUse(productId, productVersion, url, bankId, userId, pin, customerId, countryCode = 280) {
      return new _FinTSConfig(productId, productVersion, url, bankId, userId, pin, void 0, void 0, void 0, customerId, countryCode);
    }
    /**
     * Factory method to create a configuration from existing banking information
     * @param productId The product ID obtained by registering with ZKA, see https://www.hbci-zka.de/register/prod_register.htm
     * @param productVersion The version of your end product
     * @param bankingInformation The banking information obtained from a previous synchronization
     * @param userId The user ID
     * @param pin The PIN to authenticate the user
     * @param tanMethodId The ID of the TAN method to use, see config.availableTanMethods
     * @param tanMediaName The name of the TAN media to use, see config.selectedTanMethod.activeTanMedia
     * @param customerId An optional customer ID when this is not the same as the user ID
     * @param countryCode The country code of the bank, defaults to 280 (Germany)
     * @returns a FinTS configuration
     */
    static fromBankingInformation(productId, productVersion, bankingInformation, userId, pin, tanMethodId, tanMediaName, customerId, countryCode = 280) {
      return new _FinTSConfig(productId, productVersion, void 0, void 0, userId, pin, bankingInformation, tanMethodId, tanMediaName, customerId, countryCode);
    }
    /**
     * The FinTS URL of the bank
     */
    get bankingUrl() {
      return this.bankingInformation.bpd?.url ?? this.url ?? "";
    }
    /**
     * The country code of the bank
     */
    get countryCode() {
      return this.bankingInformation.bpd?.countryCode ?? this.country ?? 280;
    }
    /**
     * The bank ID (BLZ)
     */
    get bankId() {
      return this.bankingInformation.bpd?.bankId ?? this.bankIdentification ?? "";
    }
    /**
     * A list of all available TAN methods for the user
     */
    get availableTanMethods() {
      return this.bankingInformation.bpd?.supportedTanMethods?.filter((m) => this.bankingInformation.bpd?.availableTanMethodIds?.includes(m.id)) ?? [];
    }
    /**
     * Selects a TAN method by its ID for the user, see also FinTSConfig#availableTanMethods
     * @param tanMethodId The ID of the TAN method to select, corresponding to an ID in availableTanMethods
     */
    selectTanMethod(tanMethodId) {
      const tanMethod = this.availableTanMethods.find((method) => method.id === tanMethodId);
      if (!tanMethod) {
        throw new Error(`TAN Method '${tanMethodId}' is not supported`);
      }
      this.tanMethodId = tanMethodId;
      return tanMethod;
    }
    /**
     * Selects a TAN media by its name for the user
     * @param tanMediaName The name of the TAN media, corresponding to a name in selectedTanMethod.activeTanMedia
     */
    selectTanMedia(tanMediaName) {
      if (tanMediaName && !this.tanMethodId) {
        throw new Error("tanMediaName can only be used when a TAN method is also selected");
      }
      if (tanMediaName && !this.selectedTanMethod?.activeTanMedia?.includes(tanMediaName)) {
        throw new Error(`TAN media '${tanMediaName}' not found in the active TAN media list for the selected TAN method`);
      }
      this.tanMediaName = tanMediaName;
    }
    /**
     * The currently selected TAN method for the user
     */
    get selectedTanMethod() {
      return this.availableTanMethods.find((t) => t.id === this.tanMethodId);
    }
    /**
     * Gets the transaction parameters for a specific transaction ID
     * @param transId The transaction ID
     * @returns The transaction parameters or undefined if not available
     */
    getTransactionParameters(transId) {
      const transaction = this.bankingInformation.bpd?.allowedTransactions.find((t) => t.transId === transId);
      return transaction?.params;
    }
    /**
     * Checks if a transaction is supported by the bank
     * @param transId The transaction ID
     */
    isTransactionSupported(transId) {
      return this.bankingInformation.bpd?.allowedTransactions.find((t) => t.transId === transId) !== void 0;
    }
    /**
     * The account the bank meant, without demanding that it be unambiguous.
     *
     * For entries the *bank* supplied — a SEPA account from HISPA, say — rather than
     * ones a caller asked for. A caller who names an ambiguous account has made a
     * mistake worth an exception; a bank listing its own accounts has not, and
     * throwing there would break every dialog at an institution that shares numbers.
     *
     * @param account An account number with, where the bank gave one, its sub-account id
     */
    matchBankAccount(account) {
      const accounts = this.bankingInformation.upd?.bankAccounts ?? [];
      const exactMatch = accounts.find((a) => a.accountNumber === account.accountNumber && a.subAccountId === account.subAccountId);
      if (exactMatch)
        return exactMatch;
      const matches = accounts.filter((a) => a.accountNumber === account.accountNumber);
      return matches.length === 1 ? matches[0] : void 0;
    }
    /**
     * Checks if a transaction is supported for a specific account
     * @param account An account number, or an account from `bankingInformation.upd.bankAccounts`
     * @param transId The transaction ID
     */
    isAccountTransactionSupported(account, transId) {
      const bankAccount = this.getBankAccount(account);
      return !!bankAccount.allowedTransactions?.find((t) => t.transId === transId);
    }
    /**
     * Gets the maximum supported transaction version of a transaction, considering this client's support and the bank's support
     * @param transId The transaction ID
     */
    getMaxSupportedTransactionVersion(transId) {
      const definition = getSegmentDefinition(transId);
      if (!definition) {
        throw new Error(`segment definition for ${transId} not registered`);
      }
      const allowedVersions = this.bankingInformation.bpd?.allowedTransactions.find((t) => t.transId === transId)?.versions ?? [];
      const maxSupportedversion = allowedVersions.sort().findLast((version) => version <= definition.version) ?? void 0;
      return maxSupportedversion;
    }
    /**
     * Resolves an account reference against the accounts the bank reported.
     *
     * A number alone is enough wherever it is unique, which is the usual case. Where
     * it is not, this throws instead of picking one: FinTS identifies an account by
     * number *and* sub-account id, so a number that matches two accounts does not say
     * which one is meant, and answering for the wrong one produces a balance or a list
     * of transactions that belongs to a different account with nothing to indicate it.
     *
     * @param account An account number, or an account from `bankingInformation.upd.bankAccounts`
     */
    getBankAccount(account) {
      const accounts = this.bankingInformation.upd?.bankAccounts ?? [];
      if (typeof account !== "string") {
        const matchedAccount = accounts.find((a) => a.accountNumber === account.accountNumber && a.subAccountId === account.subAccountId);
        if (!matchedAccount) {
          throw Error(`Account ${account.accountNumber}${account.subAccountId ? ` (${account.subAccountId})` : ""} not found in UPD`);
        }
        return matchedAccount;
      }
      const matches = accounts.filter((a) => a.accountNumber === account);
      if (matches.length === 0) {
        throw Error(`Account ${account} not found in UPD`);
      }
      if (matches.length > 1) {
        const subAccountIds = matches.map((a) => a.subAccountId ?? "(none)").join(", ");
        throw Error(`Account number ${account} is not unique in UPD: ${matches.length} accounts share it, with sub-account ids ${subAccountIds}. Pass the account itself instead of its number, from bankingInformation.upd.bankAccounts.`);
      }
      return matches[0];
    }
  };

  // node_modules/lib-fints/dist/codes.js
  var Language;
  (function(Language2) {
    Language2[Language2["Default"] = 0] = "Default";
    Language2[Language2["German"] = 1] = "German";
    Language2[Language2["English"] = 2] = "English";
    Language2[Language2["French"] = 3] = "French";
  })(Language || (Language = {}));
  var Service;
  (function(Service2) {
    Service2[Service2["Tonline"] = 1] = "Tonline";
    Service2[Service2["TcpIp"] = 2] = "TcpIp";
    Service2[Service2["Https"] = 3] = "Https";
  })(Service || (Service = {}));
  var HashAlgorithm;
  (function(HashAlgorithm2) {
    HashAlgorithm2[HashAlgorithm2["SHA1"] = 1] = "SHA1";
    HashAlgorithm2[HashAlgorithm2["SHA256"] = 3] = "SHA256";
    HashAlgorithm2[HashAlgorithm2["SHA384"] = 4] = "SHA384";
    HashAlgorithm2[HashAlgorithm2["SHA512"] = 5] = "SHA512";
    HashAlgorithm2[HashAlgorithm2["SHA256_256"] = 6] = "SHA256_256";
  })(HashAlgorithm || (HashAlgorithm = {}));
  var SyncMode;
  (function(SyncMode2) {
    SyncMode2[SyncMode2["NewSystemId"] = 0] = "NewSystemId";
    SyncMode2[SyncMode2["LastProcessedMsgNr"] = 1] = "LastProcessedMsgNr";
    SyncMode2[SyncMode2["SignatureId"] = 2] = "SignatureId";
  })(SyncMode || (SyncMode = {}));
  var LimitType;
  (function(LimitType2) {
    LimitType2["SingleOrder"] = "E";
    LimitType2["Day"] = "T";
    LimitType2["Week"] = "W";
    LimitType2["Month"] = "M";
    LimitType2["Time"] = "Z";
  })(LimitType || (LimitType = {}));
  var UpdUsage;
  (function(UpdUsage2) {
    UpdUsage2[UpdUsage2["MissingNotAllowed"] = 0] = "MissingNotAllowed";
    UpdUsage2[UpdUsage2["MissingUnknown"] = 1] = "MissingUnknown";
  })(UpdUsage || (UpdUsage = {}));
  var CreditDebit;
  (function(CreditDebit2) {
    CreditDebit2["Credit"] = "C";
    CreditDebit2["Debit"] = "D";
  })(CreditDebit || (CreditDebit = {}));
  var TanMediaType;
  (function(TanMediaType2) {
    TanMediaType2[TanMediaType2["All"] = 0] = "All";
    TanMediaType2[TanMediaType2["Active"] = 1] = "Active";
    TanMediaType2[TanMediaType2["Available"] = 2] = "Available";
  })(TanMediaType || (TanMediaType = {}));
  var TanMediaClass;
  (function(TanMediaClass2) {
    TanMediaClass2["All"] = "A";
    TanMediaClass2["List"] = "L";
    TanMediaClass2["TanGenerator"] = "G";
    TanMediaClass2["Mobile"] = "M";
    TanMediaClass2["Secoder"] = "S";
    TanMediaClass2["Bilateral"] = "B";
  })(TanMediaClass || (TanMediaClass = {}));
  var TanMediaRequirement;
  (function(TanMediaRequirement2) {
    TanMediaRequirement2[TanMediaRequirement2["NotAllowed"] = 0] = "NotAllowed";
    TanMediaRequirement2[TanMediaRequirement2["Optional"] = 1] = "Optional";
    TanMediaRequirement2[TanMediaRequirement2["Required"] = 2] = "Required";
  })(TanMediaRequirement || (TanMediaRequirement = {}));
  var TanStatus;
  (function(TanStatus2) {
    TanStatus2[TanStatus2["Active"] = 1] = "Active";
    TanStatus2[TanStatus2["Available"] = 2] = "Available";
    TanStatus2[TanStatus2["ActiveFollowUpCard"] = 3] = "ActiveFollowUpCard";
    TanStatus2[TanStatus2["AvailableFollowUpCard"] = 4] = "AvailableFollowUpCard";
  })(TanStatus || (TanStatus = {}));
  var TanUsage;
  (function(TanUsage2) {
    TanUsage2[TanUsage2["All"] = 0] = "All";
    TanUsage2[TanUsage2["Single"] = 1] = "Single";
    TanUsage2[TanUsage2["MobileAndGenerator"] = 2] = "MobileAndGenerator";
  })(TanUsage || (TanUsage = {}));
  var TanProcess;
  (function(TanProcess2) {
    TanProcess2["Process1"] = "1";
    TanProcess2["Process2"] = "2";
    TanProcess2["Process3"] = "3";
    TanProcess2["Process4"] = "4";
    TanProcess2["Status"] = "S";
  })(TanProcess || (TanProcess = {}));

  // node_modules/lib-fints/dist/segment.js
  function decode(text) {
    const endMarkerIndex = text.lastIndexOf("'");
    if (endMarkerIndex === text.length - 1) {
      text = text.substring(0, text.length - 1);
    }
    const headerText = text.slice(0, text.indexOf("+"));
    const contentText = text.slice(text.indexOf("+") + 1);
    const header = SegmentDefinition.header.decode(headerText, 1);
    const definition = getSegmentDefinition(header.segId);
    if (!definition || definition.version < header.version) {
      return {
        header: { ...header, segId: UnkownId },
        originalId: header.segId,
        rawData: contentText
      };
    }
    let data = decodeElements(contentText, definition.elements, "+", header.version, header.segId);
    data.header = header;
    if (Array.isArray(data)) {
      const object = { header };
      object[definition.elements[0].name] = data;
      data = object;
    }
    return data;
  }
  function encode(data) {
    const definition = getSegmentDefinition(data.header.segId);
    if (!definition) {
      throw new Error(`Encoding failed, no segment definition registered for '${data.header.segId}'`);
    }
    return definition.encode(data);
  }
  function segmentToString(segment) {
    const keyedSegment = withoutCredentials(segment);
    const number = segment.header.segNr?.toString() ?? "?";
    const segId = segment.header.segId === UnkownId ? segment.originalId : segment.header.segId;
    let text = `${number.padStart(4, " ")}. ${segId} v${segment.header.version}`;
    if (segment.header.refSegNr) {
      text += ` RefSeg: ${segment.header.refSegNr}`;
    }
    const segmentDefinition = getSegmentDefinition(segment.header.segId);
    if (!segmentDefinition) {
      return `${text} (unknown segment)`;
    }
    const texts = segmentDefinition.getElementsForVersion(segment.header.version).map((element) => {
      if (element.maxCount > 1) {
        const array = keyedSegment[element.name] ?? [];
        const texts2 = array.map((value) => element.toString(value));
        return texts2.filter((text2) => !!text2).join("; ");
      } else {
        return element.toString(keyedSegment[element.name]);
      }
    });
    text += `; ${texts.filter((text2) => !!text2).join("; ")}`;
    return text;
  }
  function withoutCredentials(segment) {
    if (segment.header.segId !== "HNSHA") {
      return segment;
    }
    const signature = segment.customSignature;
    if (!signature) {
      return segment;
    }
    return {
      ...segment,
      customSignature: { pin: "***", ...signature.tan ? { tan: "***" } : {} }
    };
  }

  // node_modules/lib-fints/dist/message.js
  var Message = class _Message {
    constructor(segments) {
      __publicField(this, "segments");
      this.segments = segments;
    }
    findSegment(segmentId) {
      const segments = this.findAllSegments(segmentId);
      return segments.length > 0 ? segments[0] : void 0;
    }
    findAllSegments(segmentId) {
      return this.segments.filter((segment) => segment.header.segId === segmentId);
    }
    findAllUnknownSegments(segmentId) {
      const unknownSegments = this.segments.filter((segment) => segment.header.segId === UnkownId);
      return unknownSegments.filter((segment) => segment.originalId === segmentId);
    }
    hasReturnCode(code) {
      const hirmg = this.findSegment(HIRMG.Id);
      const hirmsList = this.findAllSegments(HIRMS.Id);
      return hirmg?.answers.some((answer) => answer.code === code) || hirmsList.some((hirms) => hirms.answers.some((answer) => answer.code === code));
    }
    getHighestReturnCode() {
      const hirmg = this.findSegment(HIRMG.Id);
      const hirmsList = this.findAllSegments(HIRMS.Id);
      const allAnswers = hirmg ? [...hirmg.answers] : [];
      hirmsList.forEach((hirms) => {
        allAnswers.push(...hirms.answers);
      });
      return allAnswers.reduce((max, answer) => answer.code > max ? answer.code : max, 0);
    }
    getBankAnswers() {
      const bankAnswers = [];
      const hirmgSegments = this.findAllSegments(HIRMG.Id);
      hirmgSegments.forEach((hirmg) => {
        bankAnswers.push(...hirmg.answers.map((message) => ({
          code: message.code,
          text: message.text,
          params: message.params
        })));
      });
      const hirmsSegments = this.findAllSegments(HIRMS.Id);
      hirmsSegments.forEach((hirms) => {
        bankAnswers.push(...hirms.answers.map((message) => ({
          code: message.code,
          text: message.text,
          params: message.params
        })));
      });
      return bankAnswers;
    }
    static decode(text, partedResponseSegId) {
      const segmentTexts = splitBySeparator(text, "'").filter((text2) => !!text2);
      const segments = segmentTexts.map((text2) => _Message.decodeSegment(text2, partedResponseSegId));
      const hnvskIndex = segments.findIndex((segment) => segment.header.segId === HNVSK.Id);
      const hnvsdIndex = segments.findIndex((segment) => segment.header.segId === HNVSD.Id);
      const isEncrypted = hnvskIndex !== -1 && hnvsdIndex !== -1 && hnvsdIndex - hnvskIndex === 1;
      if (isEncrypted) {
        const hnvsd = segments[hnvsdIndex];
        const hnvsdSegmentTexts = splitBySeparator(hnvsd.encryptedData, "'").filter((text2) => !!text2);
        const hnvsdSegments = hnvsdSegmentTexts.map((text2) => _Message.decodeSegment(text2, partedResponseSegId));
        segments.splice(hnvskIndex, 2, ...hnvsdSegments);
      }
      const message = new _Message(segments);
      return message;
    }
    static decodeSegment(text, partedResponseSegId) {
      if (partedResponseSegId && text.startsWith(`${partedResponseSegId}:`)) {
        const partedSegment = {
          header: {
            ...SegmentDefinition.header.decode(text, 1),
            segId: PARTED.Id
          },
          originalId: partedResponseSegId,
          rawData: text
        };
        return partedSegment;
      }
      return decode(text);
    }
    toString(includeUnknown = false) {
      let text = `Message with ${this.segments.length} segments:
`;
      text += this.segments.filter((segment) => includeUnknown || segment.header.segId !== UnkownId).map((segment) => segmentToString(segment)).join("\n");
      return text;
    }
  };
  var CustomerMessage = class extends Message {
    constructor(dialogId = "0", msgNr = 1) {
      const hnhbk = {
        header: { segId: HNHBK.Id, segNr: 0, version: HNHBK.Version },
        messageLength: 0,
        hbciVersion: 300,
        dialogId,
        msgNr
      };
      const hnhbs = {
        header: { segId: HNHBS.Id, segNr: 0, version: HNHBS.Version },
        msgNr
      };
      super([hnhbk, hnhbs]);
      __publicField(this, "lastSignatureNumber", 0);
    }
    encode() {
      if (this.segments.length < 3) {
        throw new Error("a message must contain at least three segments");
      }
      if (this.segments[0].header.segId !== HNHBK.Id) {
        throw new Error("the first segment in a message must always be of type HNHBK");
      }
      if (this.segments[this.segments.length - 1].header.segId !== HNHBS.Id) {
        throw new Error("the last segment in a message must always be of type HNHBS");
      }
      let segmentNumber = 1;
      this.segments.forEach((segment) => {
        segment.header.segNr = segmentNumber++;
      });
      let segments = this.segments;
      if (this.lastSignatureNumber > 0) {
        const firstSignature = this.findSegment(HNSHK.Id);
        if (!firstSignature) {
          throw new Error("no signature segment found in message");
        }
        const now = /* @__PURE__ */ new Date();
        const hnvsk = {
          header: { segId: HNVSK.Id, segNr: 998, version: HNVSK.Version },
          secProfile: { secMethod: "PIN", secVersion: firstSignature.secProfile.secVersion },
          secFunc: 998,
          secRole: 1,
          secId: { partyType: 1, partyId: firstSignature.secId.partyId },
          dateTime: { type: 1, date: now, time: now },
          encryption: {
            use: 2,
            mode: 2,
            algorithm: 13,
            keyParamValue: "00000000",
            keyParamName: 5,
            initParamName: 1
          },
          key: {
            bank: firstSignature.key.bank,
            userId: firstSignature.key.userId,
            keyType: "S",
            keyNr: 0,
            keyVersion: 0
          },
          compressMethod: 0
        };
        const innerSegments = segments.slice(1, -1);
        const hnvsd = {
          header: { segId: HNVSD.Id, segNr: 999, version: HNVSD.Version },
          encryptedData: innerSegments.map((segment) => encode(segment)).join("")
        };
        segments = [this.segments[0], hnvsk, hnvsd, this.segments[this.segments.length - 1]];
      }
      const encodedMessage = segments.map((segment) => encode(segment)).join("");
      const messageHeader = segments[0];
      messageHeader.messageLength = encodedMessage.length;
      const encodedHeader = encode(messageHeader);
      return encodedHeader + encodedMessage.substring(encodedHeader.length);
    }
    sign(countryCode, bankId, userId, pin, systemId, tanMethodId, tan) {
      const now = /* @__PURE__ */ new Date();
      this.lastSignatureNumber++;
      const hnshk = {
        header: { segId: HNSHK.Id, segNr: 0, version: HNSHK.Version },
        secProfile: { secMethod: "PIN", secVersion: tanMethodId ? 2 : 1 },
        secFunc: tanMethodId ?? 999,
        secControlRef: this.lastSignatureNumber.toString(),
        secArea: 1,
        secRole: 1,
        secId: { partyType: 1, partyId: systemId ?? "0" },
        secRefNum: 1,
        dateTime: { type: 1, date: now, time: now },
        hash: { use: 1, algorithm: HashAlgorithm.SHA256, paramName: 1 },
        signature: { use: 6, algorithm: 10, mode: 16 },
        key: {
          bank: { country: countryCode, bankId },
          userId,
          keyType: "S",
          keyNr: 0,
          keyVersion: 0
        }
      };
      this.segments.splice(1, 0, hnshk);
      const pinTan = { pin, tan };
      const hnsha = {
        header: { segId: HNSHA.Id, segNr: 0, version: HNSHA.Version },
        secControlRef: this.lastSignatureNumber.toString(),
        customSignature: pinTan
      };
      this.segments.splice(this.segments.length - 1, 0, hnsha);
    }
    addSegment(segment) {
      let firstSignatureEndIndex = this.segments.findIndex((segment2) => segment2.header.segId === HNSHA.Id);
      if (firstSignatureEndIndex === -1) {
        firstSignatureEndIndex = this.segments.length - 1;
      }
      this.segments.splice(firstSignatureEndIndex, 0, segment);
    }
  };
  var CustomerOrderMessage = class extends CustomerMessage {
    constructor(orderSegId, orderResponseSegId, dialogId = "0", msgNr = 1) {
      super(dialogId, msgNr);
      __publicField(this, "orderSegId");
      __publicField(this, "orderResponseSegId");
      this.orderSegId = orderSegId;
      this.orderResponseSegId = orderResponseSegId;
    }
    get supportsPartedResponseSegments() {
      const definition = getSegmentDefinition(this.orderSegId);
      return definition?.elements.some((element) => element.name === "continuationMark") ?? false;
    }
  };

  // node_modules/lib-fints/dist/responseError.js
  function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
  }
  function toResponseError(error) {
    return { message: errorMessage(error), cause: error };
  }

  // node_modules/lib-fints/dist/httpClient.js
  var _HttpClient = class _HttpClient {
    constructor(url, debug = false, debugRaw = false) {
      __publicField(this, "url");
      __publicField(this, "debug");
      __publicField(this, "debugRaw");
      this.url = url;
      this.debug = debug;
      this.debugRaw = debugRaw;
    }
    async sendMessage(message) {
      const encodedMessage = message.encode();
      try {
        return await this.postMessage(message, encodedMessage);
      } catch (error) {
        if (error instanceof BankCommunicationError) {
          throw error;
        }
        throw new BankCommunicationError(errorMessage(error), { cause: error });
      }
    }
    async postMessage(message, encodedMessage) {
      const requestBuffer = RBuffer.from(encodedMessage, "latin1");
      if (this.debug) {
        console.log("Request Message:\n");
        if (this.debugRaw) {
          console.log(redactSignature(encodedMessage).split("'").join("\n"));
        } else {
          console.log(message.toString());
        }
      }
      const response = await fintsFetch(this.url, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: requestBuffer.toString("base64"),
        signal: _HttpClient.timeoutMs === void 0 ? void 0 : AbortSignal.timeout(_HttpClient.timeoutMs),
        // A redirect is not followed: a 307 or 308 would send the message, and with it the
        // PIN, again to another address, and the bank may have processed it already. A bank
        // URL that redirects (for example http to https) therefore fails with status 3xx.
        redirect: "manual"
      });
      if (response.ok) {
        const responseBuffer = RBuffer.from(await response.text(), "base64");
        const responseText = responseBuffer.toString("latin1");
        try {
          if (!responseText.startsWith("HNHBK")) {
            throw new Error("The reply of the bank is not a FinTS message");
          }
          const customerOrderMessage = message;
          const responseMessage = Message.decode(responseText, customerOrderMessage.supportsPartedResponseSegments ? customerOrderMessage.orderResponseSegId : void 0);
          if (responseMessage.getBankAnswers().length === 0) {
            throw new Error("The bank reply carried no answer");
          }
          if (this.debug) {
            console.log("Response Message:\n");
            if (this.debugRaw) {
              console.log(responseText.split("'").join("\n"));
            } else {
              console.log(`Response Message:
${responseMessage.toString(true)}
`);
            }
          }
          return responseMessage;
        } catch (error) {
          if (this.debug) {
            console.error("Error decoding response message:", error);
            console.error("Response Message Content:\n", responseText.split("'").join("\n"));
          }
          throw error;
        }
      } else {
        const body = await response.text();
        if (this.debug) {
          console.log(`Error response:
${body}`);
        }
        throw Error(`Request failed with status code ${response.status}`);
      }
    }
  };
  /**
   * How long to wait for the bank's answer to one message, in milliseconds. Unset (the
   * default) waits as long as the connection lasts; set it so that a bank that doesn't
   * answer can't keep a dialog (and the caller) waiting forever.
   */
  __publicField(_HttpClient, "timeoutMs");
  var HttpClient = _HttpClient;
  function redactSignature(encodedMessage) {
    return encodedMessage.replace(/HNSHA:(?:\?.|[^'?])*'/g, "HNSHA:***'");
  }

  // node_modules/lib-fints/dist/interactions/customerInteraction.js
  var CustomerInteraction = class {
    constructor(segId) {
      __publicField(this, "segId");
      __publicField(this, "dialog");
      this.segId = segId;
    }
    getSegments(config) {
      return this.createSegments(config);
    }
    handleClientResponse(message) {
      const clientResponse = this.handleBaseResponse(message);
      const currentBankingInformationSnapshot = JSON.stringify(this.dialog?.config.bankingInformation);
      if (clientResponse.success && !clientResponse.requiresTan) {
        try {
          this.handleResponse(message, clientResponse);
        } catch (error) {
          clientResponse.success = false;
          clientResponse.error = toResponseError(error);
          this.prepareFailedResponse(clientResponse);
        }
      }
      clientResponse.bankingInformationUpdated = currentBankingInformationSnapshot !== JSON.stringify(this.dialog?.config.bankingInformation);
      return clientResponse;
    }
    /**
     * Called with a response that failed before the bank's answer could be turned into a result,
     * so the fields that callers read from this kind of response are present and empty. Does
     * nothing by default.
     */
    prepareFailedResponse(_response) {
    }
    parseHHDUC(tanChallengeHHDUC) {
      let offset = 0;
      const bytes = new Uint8Array(tanChallengeHHDUC.length);
      for (let i = 0; i < tanChallengeHHDUC.length; i++) {
        bytes[i] = tanChallengeHHDUC.charCodeAt(i) & 255;
      }
      const countAsString = Array.from(bytes.slice(offset, 2), (b) => String(b)).join("");
      offset += 2;
      const count = parseInt(countAsString, 10);
      const mimeTypeArray = bytes.slice(offset, offset + count);
      const mimeType = new TextDecoder("iso-8859-1").decode(mimeTypeArray);
      offset += count;
      const hi = bytes[offset];
      const lo = bytes[offset + 1];
      const imageSize = (hi << 8) + lo;
      offset += 2;
      const image = bytes.slice(offset, offset + imageSize);
      return { mimeType, image };
    }
    handleBaseResponse(response) {
      const hnhbk = response.findSegment(HNHBK.Id);
      const dialogId = hnhbk?.dialogId ?? "";
      const bankAnswers = response.getBankAnswers();
      if (response.hasReturnCode(30) || response.hasReturnCode(3955) || response.hasReturnCode(3956) || response.hasReturnCode(3957)) {
        const hitan = response.findSegment(HITAN.Id);
        if (hitan) {
          return {
            dialogId,
            success: true,
            bankingInformationUpdated: false,
            bankAnswers,
            requiresTan: true,
            tanReference: hitan.orderReference,
            tanChallenge: hitan.challenge ?? bankAnswers.find((answer) => answer.code === 3955)?.text ?? bankAnswers.find((answer) => answer.code === 3956)?.text ?? bankAnswers.find((answer) => answer.code === 3957)?.text ?? "",
            tanPhoto: hitan.challengeHhdUc ? this.parseHHDUC(hitan.challengeHhdUc) : void 0,
            tanChallengeHhdUc: hitan.challengeHhdUc,
            tanMediaName: hitan.tanMedia
          };
        } else {
          throw new Error("HITAN segment not found in response, despite return code indicating security approval");
        }
      }
      return {
        dialogId,
        success: response.getHighestReturnCode() < 9e3,
        bankingInformationUpdated: false,
        bankAnswers,
        requiresTan: false
      };
    }
  };
  var CustomerOrderInteraction = class extends CustomerInteraction {
    constructor(segId, responseSegId) {
      super(segId);
      __publicField(this, "responseSegId");
      this.responseSegId = responseSegId;
    }
  };

  // node_modules/lib-fints/dist/interactions/endDialogInteraction.js
  var EndDialogInteraction = class extends CustomerInteraction {
    constructor() {
      super(HKEND.Id);
    }
    createSegments(_config) {
      const hkend = {
        header: { segId: HKEND.Id, segNr: 0, version: HKEND.Version },
        dialogId: this.dialog?.dialogId ?? "0"
      };
      return [hkend];
    }
    handleResponse(_response, _clientResponse) {
    }
  };

  // node_modules/lib-fints/dist/interactions/sepaAccountInteraction.js
  var SepaAccountInteraction = class extends CustomerOrderInteraction {
    constructor(accounts, maxEntries) {
      super(HKSPA.Id, HISPA.Id);
      __publicField(this, "accounts");
      __publicField(this, "maxEntries");
      this.accounts = accounts;
      this.maxEntries = maxEntries;
    }
    createSegments(init) {
      if (!init.isTransactionSupported(this.segId)) {
        throw Error(`Business transaction '${this.segId}' is not supported by this bank`);
      }
      const version = init.getMaxSupportedTransactionVersion(HKSPA.Id);
      if (!version) {
        throw Error(`There is no supported version for business transaction '${HKSPA.Id}'`);
      }
      const accounts = this.accounts?.map((account) => init.getBankAccount(account));
      const hkspa = {
        header: { segId: HKSPA.Id, segNr: 0, version },
        accounts,
        maxEntries: this.maxEntries
      };
      return [hkspa];
    }
    handleResponse(response, clientResponse) {
      const hispaSegments = response.findAllSegments(HISPA.Id);
      if (hispaSegments.length > 0) {
        clientResponse.sepaAccounts = hispaSegments.flatMap((segment) => segment.sepaAccounts ?? []);
        this.dialog?.config.bankingInformation.upd?.bankAccounts.forEach((bankAccount) => {
          bankAccount.isSepaAccount = false;
        });
        clientResponse.sepaAccounts.forEach((sepaAccount) => {
          const bankAccount = this.dialog?.config.matchBankAccount(sepaAccount);
          if (bankAccount && !bankAccount.isSepaAccount) {
            bankAccount.isSepaAccount = sepaAccount.isSepaAccount;
            bankAccount.iban = sepaAccount.iban;
            bankAccount.bic = sepaAccount.bic;
          }
        });
      }
    }
  };

  // node_modules/lib-fints/dist/interactions/tanMediaInteraction.js
  var TanMediaInteraction = class extends CustomerOrderInteraction {
    constructor() {
      super(HKTAB.Id, HITAB.Id);
    }
    createSegments(init) {
      const version = init.getMaxSupportedTransactionVersion(HKTAB.Id);
      if (!version) {
        throw Error(`There is no supported version for business transaction '${HKTAB.Id}`);
      }
      const hktab = {
        header: { segId: HKTAB.Id, segNr: 0, version },
        // All media, because a Sparkasse refuses a request for only the active ones (as
        // HBCI4Java notes), so the active ones are picked from the answer
        mediaType: TanMediaType.All,
        mediaClass: TanMediaClass.All
      };
      return [hktab];
    }
    handleResponse(response, clientResponse) {
      const hitab = response.findSegment(HITAB.Id);
      if (hitab) {
        clientResponse.tanMediaList = (hitab.mediaList ?? []).filter((media) => media.status === TanStatus.Active || media.status === TanStatus.ActiveFollowUpCard).map((media) => media.name).filter((name) => name);
        const tanMethod = this.dialog?.config.selectedTanMethod;
        if (tanMethod) {
          tanMethod.activeTanMedia = clientResponse.tanMediaList;
        }
      }
    }
  };

  // node_modules/lib-fints/dist/interactions/initDialogInteraction.js
  var InitDialogInteraction = class extends CustomerInteraction {
    constructor(config, syncSystemId = false) {
      super(HKIDN.Id);
      __publicField(this, "config");
      __publicField(this, "syncSystemId");
      this.config = config;
      this.syncSystemId = syncSystemId;
    }
    createSegments(init) {
      const segments = [];
      const hkidn = {
        header: { segId: HKIDN.Id, segNr: 0, version: HKIDN.Version },
        bank: { country: init.countryCode, bankId: init.bankId },
        customerId: init.customerId ?? init.userId ?? "9999999999",
        systemId: init.bankingInformation.systemId,
        systemIdRequired: this.config.userId ? 1 : 0
      };
      segments.push(hkidn);
      const hkvvb = {
        header: { segId: HKVVB.Id, segNr: 0, version: HKVVB.Version },
        bpdVersion: init.bankingInformation.bpd?.version ?? 0,
        updVersion: init.bankingInformation.upd?.version ?? 0,
        dialogLanguage: Language.Default,
        productId: init.productId,
        productVersion: init.productVersion
      };
      segments.push(hkvvb);
      if (this.syncSystemId && this.config.userId && init.bankingInformation.systemId === "0") {
        const hksyn = {
          header: { segId: HKSYN.Id, segNr: 0, version: HKSYN.Version },
          mode: SyncMode.NewSystemId
        };
        segments.push(hksyn);
      }
      return segments;
    }
    handleResponse(response, clientResponse) {
      const hisyn = response.findSegment(HISYN.Id);
      if (hisyn?.systemId) {
        this.config.bankingInformation.systemId = hisyn.systemId;
      }
      const bankAnswers = clientResponse.bankAnswers;
      const hibpa = response.findSegment(HIBPA.Id);
      if (hibpa) {
        const hitansSegments = response.findAllSegments(HITANS.Id);
        hitansSegments.sort((a, b) => b.header.version - a.header.version);
        const supportedTanMethods = [];
        hitansSegments.forEach((hitans) => {
          supportedTanMethods.push(...hitans?.params.tanMethods.map((method) => ({
            id: method.secFunc,
            name: method.methodName,
            version: hitans.header.version,
            isDecoupled: isDecoupledTanMethod(method),
            activeTanMediaCount: method.activeTanMedia,
            activeTanMedia: [],
            tanMediaRequirement: method.tanMediaRequired,
            decoupled: isDecoupledTanMethod(method) ? {
              maxStatusRequests: method.decoupledMaxStatusRequests ?? 0,
              waitingSecondsBeforeFirstStatusRequest: method.decoupledWaitBeforeFirstStatusRequest ?? 0,
              waitingSecondsBetweenStatusRequests: method.decoupledWaitBetweenStatusRequests ?? 0,
              manualConfirmationAllowed: method.decoupledManualConfirmationAllowed ?? false,
              autoConfirmationAllowed: method.decoupledAutoConfirmationAllowed ?? false
            } : void 0
          })).filter((method) => !supportedTanMethods.some((existing) => existing.id === method.id)) ?? []);
        });
        let bankingUrl = this.config.bankingUrl;
        if (this.config.followBankEndpoint) {
          const hikom = response.findSegment(HIKOM.Id);
          const https = hikom?.comParams.find((entry) => entry.service === HTTPS_SERVICE);
          if (https) {
            bankingUrl = https.address.toLowerCase().startsWith("https://") ? https.address : `https://${https.address}`;
          }
        }
        const hipins = response.findSegment(HIPINS.Id);
        if (!hipins) {
          throw new Error("Bank does not support PIN/TAN transactions (HIPINS segment not found in BPA)");
        }
        const bankTransactions = hipins.params.transactions.map((t) => {
          return { transId: t.transId, tanRequired: t.tanRequired, versions: [] };
        });
        bankTransactions.forEach((transaction) => {
          if (transaction.transId.startsWith("HK") || transaction.transId.startsWith("DK")) {
            const paramSegId = `HI${transaction.transId.slice(2)}S`;
            const paramSegments = [
              ...response.findAllSegments(paramSegId)
            ];
            const unknownParamSegments = [...response.findAllUnknownSegments(paramSegId)];
            paramSegments.forEach((paramSegment) => {
              if (paramSegment) {
                transaction.versions.push(paramSegment.header.version);
                transaction.params = paramSegment.params;
              }
            });
            unknownParamSegments.forEach((paramSegment) => {
              if (paramSegment) {
                transaction.versions.push(paramSegment.header.version);
              }
            });
          }
        });
        const bpd = {
          version: hibpa?.bpdVersion,
          countryCode: hibpa?.bank.country,
          bankId: hibpa?.bank.bankId,
          bankName: hibpa?.bankName,
          maxTransactionsPerMessage: hibpa?.maxNumTransactions,
          supportedLanguages: hibpa?.supportedLanguages,
          supportedHbciVersions: hibpa?.supportedHbciVersions,
          url: bankingUrl,
          supportedTanMethods,
          availableTanMethodIds: [],
          allowedTransactions: bankTransactions
        };
        this.config.bankingInformation.bpd = bpd;
      }
      const tanMethodMessaqe = bankAnswers.find((answer) => answer.code === 3920);
      if (tanMethodMessaqe && this.config.bankingInformation.bpd) {
        this.config.bankingInformation.bpd.availableTanMethodIds = tanMethodMessaqe.params?.map((p) => Number.parseInt(p, 10)) ?? [];
      }
      const hiupa = response.findSegment(HIUPA.Id);
      if (hiupa) {
        const hiupds = response.findAllSegments(HIUPD.Id);
        const accounts = hiupds.filter((upd2) => upd2.account).map((upd2) => {
          return {
            accountNumber: upd2.account.accountNumber,
            subAccountId: upd2.account.subAccountId,
            bank: upd2.account.bank,
            iban: upd2.iban,
            customerId: upd2.customerId,
            accountType: finTsAccountTypeToEnum(upd2.accountType),
            currency: upd2.currency,
            holder1: upd2.accountHolder1,
            holder2: upd2.accountHolder2,
            product: upd2.accountProduct,
            limit: upd2.accountLimit,
            allowedTransactions: upd2.allowedTransactions?.filter((t) => !!t)
          };
        });
        const upd = {
          version: hiupa.updVersion,
          usage: hiupa.updUsage,
          bankAccounts: accounts
        };
        this.config.bankingInformation.upd = upd;
      }
      const hikimSegments = response.findAllSegments(HIKIM.Id);
      const bankMessages = hikimSegments.map((s) => ({
        subject: s.subject,
        text: s.text
      }));
      this.config.bankingInformation.bankMessages = bankMessages;
      clientResponse.bankingInformation = this.config.bankingInformation;
      if (this.dialog?.initTanReference !== void 0) {
        return;
      }
      if (this.config.selectedTanMethod && this.config.selectedTanMethod.tanMediaRequirement > TanMediaRequirement.NotAllowed && this.config.isTransactionSupported(HKTAB.Id)) {
        this.dialog?.addCustomerInteraction(new TanMediaInteraction(), true);
      }
      const bankAccounts = this.config.bankingInformation?.upd?.bankAccounts;
      if (bankAccounts) {
        if (bankAccounts.some((account) => account.isSepaAccount === void 0) && this.config.isTransactionSupported(HKSPA.Id)) {
          this.dialog?.addCustomerInteraction(new SepaAccountInteraction(), true);
        }
      }
    }
  };
  function isDecoupledTanMethod(tanMethod) {
    if (tanMethod.zkaMethod === "Decoupled" || tanMethod.zkaMethod === "DecoupledPush") {
      return true;
    }
    if (tanMethod.decoupledMaxStatusRequests !== void 0 || tanMethod.decoupledWaitBeforeFirstStatusRequest !== void 0 || tanMethod.decoupledWaitBetweenStatusRequests !== void 0 || tanMethod.decoupledManualConfirmationAllowed !== void 0 || tanMethod.decoupledAutoConfirmationAllowed !== void 0) {
      return true;
    }
    return false;
  }

  // node_modules/lib-fints/dist/dialog.js
  var FIRST_ERROR_CODE = 9e3;
  var APPROVAL_REQUEST_CODES = [30, 3955, 3956, 3957];
  var DIALOG_END_CODES = [100, 9e3, 9800];
  var MAX_CONTINUATIONS = 100;
  var Dialog = class {
    constructor(config, syncSystemId = false) {
      __publicField(this, "config");
      __publicField(this, "dialogId", "0");
      __publicField(this, "lastMessageNumber", 0);
      __publicField(this, "interactions", []);
      __publicField(this, "responses", /* @__PURE__ */ new Map());
      __publicField(this, "currentInteractionIndex", 0);
      __publicField(this, "isInitialized", false);
      __publicField(this, "hasEnded", false);
      __publicField(this, "httpClient");
      /**
       * Response segments of a multi-part result received before the bank interrupted the
       * collection with a request for approval. They belong to the result that follows the
       * approval and are put back in front of it.
       */
      __publicField(this, "pendingPortions", []);
      /**
       * The PIN/TAN management order (such as HKTAB) this dialog is opened for. Its
       * initialisation then refers to that order in its HKTAN instead of to HKIDN, carries
       * the TAN media name only when one is known, and adds no further orders (FinTS PIN/TAN
       * chapter B.4.3.1).
       */
      __publicField(this, "initTanReference");
      this.config = config;
      if (!this.config) {
        throw new Error("configuration must be provided");
      }
      this.httpClient = this.getHttpClient();
      this.interactions.push(new InitDialogInteraction(this.config, syncSystemId));
      this.interactions.push(new EndDialogInteraction());
      this.interactions.forEach((interaction) => {
        interaction.dialog = this;
      });
    }
    get currentInteraction() {
      return this.interactions[this.currentInteractionIndex];
    }
    async start() {
      if (this.isInitialized) {
        throw new Error("dialog has already been initialized");
      }
      if (this.hasEnded) {
        throw Error("cannot start a dialog that has already ended");
      }
      if (this.lastMessageNumber > 0) {
        throw new Error("dialog start can only be called on a new dialog");
      }
      let clientResponse;
      do {
        const message = this.createCurrentCustomerMessage();
        clientResponse = await this.sendAndHandle(message);
        this.checkEnded(clientResponse);
        this.dialogId = clientResponse.dialogId;
        this.responses.set(this.currentInteraction.segId, clientResponse);
        if (clientResponse.success && !clientResponse.requiresTan) {
          this.currentInteractionIndex++;
          if (this.currentInteractionIndex > 0) {
            this.isInitialized = true;
          }
        }
      } while (!this.hasEnded && this.currentInteractionIndex < this.interactions.length && clientResponse.success && !clientResponse.requiresTan);
      return this.responses;
    }
    async continue(tanOrderReference, tan) {
      if (!tanOrderReference) {
        throw Error("tanOrderReference must be provided to continue a customer order with a TAN");
      }
      if (!this.config.selectedTanMethod?.isDecoupled && !tan) {
        throw Error("TAN must be provided for non-decoupled TAN methods");
      }
      if (this.hasEnded) {
        throw Error("cannot continue a customer order when dialog has already ended");
      }
      if (!this.currentInteraction) {
        throw new Error("there is no running customer interaction in this dialog to continue");
      }
      let clientResponse;
      let isFirstMessage = true;
      do {
        const message = isFirstMessage ? this.createCurrentTanMessage(tanOrderReference, tan) : this.createCurrentCustomerMessage();
        clientResponse = await this.sendAndHandle(message);
        this.checkEnded(clientResponse);
        this.dialogId = clientResponse.dialogId;
        this.responses.set(this.currentInteraction.segId, clientResponse);
        if (clientResponse.success && !clientResponse.requiresTan) {
          this.currentInteractionIndex++;
          if (this.currentInteractionIndex > 0) {
            this.isInitialized = true;
          }
        }
        isFirstMessage = false;
      } while (!this.hasEnded && this.currentInteractionIndex < this.interactions.length && clientResponse.success && !clientResponse.requiresTan);
      return this.responses;
    }
    addCustomerInteraction(interaction, afterCurrent = false) {
      if (this.hasEnded) {
        throw Error("cannot queue another customer interaction when dialog has already ended");
      }
      const isCustomerOrder = interaction instanceof CustomerOrderInteraction;
      if (isCustomerOrder && !this.config.isTransactionSupported(interaction.segId)) {
        throw Error(`customer order transaction ${interaction.segId} is not supported according to the BPD`);
      }
      interaction.dialog = this;
      if (afterCurrent) {
        this.interactions.splice(this.currentInteractionIndex + 1, 0, interaction);
        return;
      }
      this.interactions.splice(this.interactions.length - 1, 0, interaction);
    }
    /**
     * Sends a message and returns the client response. A failure of the exchange with the bank
     * (BankCommunicationError) does not throw: it ends the dialog and returns a failed response.
     */
    async sendAndHandle(message) {
      try {
        return await this.sendAndProcess(message);
      } catch (error) {
        if (!(error instanceof BankCommunicationError)) {
          throw error;
        }
        this.hasEnded = true;
        this.pendingPortions = [];
        const failedResponse = {
          dialogId: this.dialogId,
          success: false,
          bankingInformationUpdated: false,
          bankAnswers: [],
          requiresTan: false,
          // the original error (e.g. the TimeoutError) is the cause, if there is one
          error: { message: error.message, cause: error.cause ?? error }
        };
        this.currentInteraction.prepareFailedResponse(failedResponse);
        return failedResponse;
      }
    }
    /**
     * Sends a message, collects a response the bank spreads over several messages and lets the
     * current interaction turn the result into a client response.
     */
    async sendAndProcess(message) {
      const responseMessage = await this.httpClient.sendMessage(message);
      const decidingMessage = await this.handlePartedMessages(message, responseMessage, this.currentInteraction);
      const result = decidingMessage ?? responseMessage;
      this.restorePendingPortions(result);
      const clientResponse = this.currentInteraction.handleClientResponse(result);
      if (clientResponse.error) {
        await this.endAfterFailure(result);
      }
      return clientResponse;
    }
    /** Best effort: tries to end the dialog at the bank; a failure to do so is ignored, the dialog times out there. */
    async endAfterFailure(lastResponse) {
      if (this.hasEnded) {
        return;
      }
      this.hasEnded = true;
      const failedInteractionIndex = this.currentInteractionIndex;
      try {
        this.dialogId = lastResponse.findSegment(HNHBK.Id)?.dialogId ?? this.dialogId;
        const endIndex = this.interactions.findIndex((interaction) => interaction.segId === HKEND.Id);
        if (endIndex < 0) {
          return;
        }
        this.currentInteractionIndex = endIndex;
        await this.httpClient.sendMessage(this.createCurrentCustomerMessage());
      } catch {
      } finally {
        this.currentInteractionIndex = failedInteractionIndex;
      }
    }
    /**
     * Puts the portions kept across an approval back in front of the result that follows
     * it. While the bank still asks for approval they are kept; an error discards them,
     * as the result will not be a complete one.
     */
    restorePendingPortions(result) {
      const interaction = this.currentInteraction;
      if (this.pendingPortions.length === 0 || this.asksForApproval(result)) {
        return;
      }
      if (interaction instanceof CustomerOrderInteraction && result.getHighestReturnCode() < FIRST_ERROR_CODE) {
        const segId = interaction.responseSegId;
        const first = result.segments.findIndex((segment) => segment.header.segId === segId);
        const trailer = result.segments.findIndex((segment) => segment.header.segId === HNHBS.Id);
        const index = first >= 0 ? first : trailer >= 0 ? trailer : result.segments.length;
        result.segments.splice(index, 0, ...this.pendingPortions);
      }
      this.pendingPortions = [];
    }
    createCurrentCustomerMessage() {
      this.lastMessageNumber++;
      const isCustomerOrder = this.currentInteraction instanceof CustomerOrderInteraction;
      const message = isCustomerOrder ? new CustomerOrderMessage(this.currentInteraction.segId, this.currentInteraction.responseSegId, this.dialogId, this.lastMessageNumber) : new CustomerMessage(this.dialogId, this.lastMessageNumber);
      const tanMethod = this.config.selectedTanMethod;
      const isScaSupported = tanMethod && tanMethod.version >= 6;
      let isTanMethodNeeded = isScaSupported && this.currentInteraction.segId !== HKEND.Id;
      if (isCustomerOrder) {
        const bankTransaction = this.config.bankingInformation.bpd?.allowedTransactions.find((t) => t.transId === this.currentInteraction.segId);
        isTanMethodNeeded = isTanMethodNeeded && bankTransaction?.tanRequired;
      }
      if (this.config.userId && this.config.pin) {
        message.sign(this.config.countryCode, this.config.bankId, this.config.userId, this.config.pin, this.config.bankingInformation.systemId, isScaSupported ? this.config.tanMethodId : void 0);
      }
      const segments = this.currentInteraction.getSegments(this.config);
      segments.forEach((segment) => {
        message.addSegment(segment);
      });
      if (this.config.userId && this.config.pin && isTanMethodNeeded) {
        const managementOrder = isCustomerOrder ? void 0 : this.initTanReference;
        const hktan = {
          header: { segId: HKTAN.Id, segNr: 0, version: tanMethod?.version ?? 0 },
          tanProcess: TanProcess.Process4,
          segId: managementOrder ?? this.currentInteraction.segId,
          tanMedia: managementOrder ? this.config.tanMediaName : this.getTanMediaName()
        };
        message.addSegment(hktan);
      }
      return message;
    }
    createCurrentTanMessage(tanOrderReference, tan) {
      this.lastMessageNumber++;
      const message = new CustomerMessage(this.dialogId, this.lastMessageNumber);
      if (this.config.userId && this.config.pin) {
        message.sign(this.config.countryCode, this.config.bankId, this.config.userId, this.config.pin, this.config.bankingInformation?.systemId, this.config.tanMethodId, tan);
      }
      if (this.config.userId && this.config.pin && this.config.tanMethodId) {
        const hktan = {
          header: { segId: HKTAN.Id, segNr: 0, version: this.config.selectedTanMethod?.version ?? 0 },
          tanProcess: this.config.selectedTanMethod?.isDecoupled ? TanProcess.Status : TanProcess.Process2,
          segId: this.currentInteraction.segId,
          orderRef: tanOrderReference,
          nextTan: false,
          tanMedia: this.getTanMediaName()
        };
        message.addSegment(hktan);
      }
      return message;
    }
    getTanMediaName() {
      const requirement = this.config.selectedTanMethod?.tanMediaRequirement ?? TanMediaRequirement.NotAllowed;
      if (requirement === TanMediaRequirement.NotAllowed) {
        return void 0;
      }
      if (requirement === TanMediaRequirement.Required) {
        return this.config.tanMediaName ?? "default";
      }
      return this.config.tanMediaName;
    }
    /**
     * Collects a response that the bank spreads over several messages.
     *
     * When the bank cannot fit a response into one message it answers with code 3040 plus
     * a continuation mark. Repeating the order with that mark yields the next portion —
     * as a COMPLETE, self-contained response segment, not as a byte-wise continuation of
     * the previous one. A HICAZ follow-up, for example, repeats the account and the CAMT
     * descriptor before carrying its own share of the statements.
     *
     * Every portion is therefore decoded on its own and all of them are placed into the
     * response message the caller holds. Combining their payloads needs to know what the
     * payload means — one MT940 stream continues, a list of CAMT documents is appended —
     * so that step belongs to the interaction, which does it via `findAllSegments`.
     *
     * Returns the follow-up response that interrupted the collection (an error or a
     * request for approval), if any. It replaces the collected response as the result.
     */
    async handlePartedMessages(message, responseMessage, interaction) {
      const partedSegments = responseMessage.findAllSegments(PARTED.Id);
      const continuesAfterTan = partedSegments.length === 0 && interaction instanceof CustomerOrderInteraction && !(message instanceof CustomerOrderMessage) && // without a continuation mark in the order segment, repeating it would change nothing
      (getSegmentDefinition(interaction.segId)?.elements.some((element) => element.name === "continuationMark") ?? false) && responseMessage.hasReturnCode(3040);
      if (partedSegments.length === 0 && !continuesAfterTan) {
        return void 0;
      }
      let requestMessage = message;
      let needsNewNumber = true;
      if (continuesAfterTan) {
        requestMessage = this.createCurrentCustomerMessage();
        needsNewNumber = false;
      }
      const callersMessage = responseMessage;
      const rawPortions = partedSegments.map((segment) => segment.rawData);
      let continuations = 0;
      while (responseMessage.hasReturnCode(3040)) {
        if (++continuations > MAX_CONTINUATIONS) {
          throw new BankCommunicationError(`Bank still announces more data (code 3040) after ${MAX_CONTINUATIONS} continuation messages`);
        }
        const answers = responseMessage.getBankAnswers();
        const segmentWithContinuation = requestMessage.segments.find((s) => s.header.segId === interaction.segId);
        if (!segmentWithContinuation) {
          throw new BankCommunicationError(`Response contains segment with further information, but corresponding segment could not be found or is not specified`);
        }
        const answer = answers.find((a) => a.code === 3040);
        if (!answer || !answer.params || answer.params.length === 0) {
          throw new BankCommunicationError("Expected bank answer to contain continuation mark parameters (code 3040)");
        }
        if (answer.params[0] === segmentWithContinuation.continuationMark) {
          throw new BankCommunicationError("Bank sent the same continuation mark again instead of the next portion");
        }
        segmentWithContinuation.continuationMark = answer.params[0];
        if (needsNewNumber) {
          this.renumber(requestMessage);
        }
        needsNewNumber = true;
        const nextResponseMessage = await this.httpClient.sendMessage(requestMessage);
        if (this.interruptsContinuation(nextResponseMessage)) {
          if (this.asksForApproval(nextResponseMessage)) {
            this.pendingPortions.push(...continuesAfterTan ? callersMessage.segments.filter((s) => s.header.segId === interaction.responseSegId) : [], ...rawPortions.map((raw) => decode(raw)));
          }
          return nextResponseMessage;
        }
        rawPortions.push(...nextResponseMessage.findAllSegments(PARTED.Id).map((segment) => segment.rawData));
        responseMessage = nextResponseMessage;
      }
      const index = continuesAfterTan ? this.indexAfterLastSegment(callersMessage, interaction.responseSegId) : callersMessage.segments.indexOf(partedSegments[0]);
      const withoutPlaceholders = callersMessage.segments.filter((segment) => segment.header.segId !== PARTED.Id);
      withoutPlaceholders.splice(index, 0, ...rawPortions.map((raw) => this.decodePortion(raw)));
      callersMessage.segments = withoutPlaceholders;
      return void 0;
    }
    decodePortion(raw) {
      try {
        return decode(raw);
      } catch (error) {
        throw new BankCommunicationError(`The bank's answer cannot be read: ${errorMessage(error)}`, {
          cause: error
        });
      }
    }
    /** A missing HNHBK/HNHBS means a message we built ourselves is broken; that is a bug, not a communication failure. */
    renumber(message) {
      const hnhbkSegment = message.findSegment(HNHBK.Id);
      if (!hnhbkSegment) {
        throw new Error("HNHBK segment not found in message");
      }
      const hnhbsSegment = message.findSegment(HNHBS.Id);
      if (!hnhbsSegment) {
        throw new Error("HNHBS segment not found in message");
      }
      hnhbkSegment.msgNr = ++this.lastMessageNumber;
      hnhbsSegment.msgNr = hnhbkSegment.msgNr;
    }
    /** Position behind the last segment with the given id, or before the closing HNHBS. */
    indexAfterLastSegment(message, segId) {
      const last = message.segments.map((s) => s.header.segId).lastIndexOf(segId);
      if (last >= 0) {
        return last + 1;
      }
      const trailer = message.segments.findIndex((s) => s.header.segId === HNHBS.Id);
      return trailer >= 0 ? trailer : message.segments.length;
    }
    interruptsContinuation(response) {
      return response.getHighestReturnCode() >= FIRST_ERROR_CODE || this.asksForApproval(response);
    }
    asksForApproval(response) {
      return APPROVAL_REQUEST_CODES.some((code) => response.hasReturnCode(code));
    }
    checkEnded(response) {
      if (response.bankAnswers.some((answer) => DIALOG_END_CODES.includes(answer.code))) {
        this.hasEnded = true;
      }
    }
    getHttpClient() {
      return new HttpClient(this.config.bankingUrl, this.config.debugEnabled);
    }
  };

  // node_modules/lib-fints/dist/accountDescriptor.js
  function nationalAccount(account) {
    return {
      accountNumber: account.accountNumber,
      subAccountId: account.subAccountId,
      bank: account.bank
    };
  }
  function internationalAccount(config, account) {
    if (!account.iban) {
      return nationalAccount(account);
    }
    const hispas = config.getTransactionParameters(HKSPA.Id);
    return hispas?.nationalAccountAllowed === false ? { iban: account.iban, bic: account.bic } : {
      iban: account.iban,
      bic: account.bic,
      accountNumber: account.accountNumber,
      subAccountId: account.subAccountId,
      bank: account.bank
    };
  }

  // node_modules/lib-fints/dist/interactions/balanceInteraction.js
  var BalanceInteraction = class extends CustomerOrderInteraction {
    constructor(account) {
      super(HKSAL.Id, HISAL.Id);
      __publicField(this, "account");
      this.account = account;
    }
    createSegments(init) {
      const bankAccount = init.getBankAccount(this.account);
      if (!init.isAccountTransactionSupported(this.account, this.segId)) {
        throw Error(`Account ${describeAccount(this.account)} does not support business transaction '${this.segId}'`);
      }
      const version = init.getMaxSupportedTransactionVersion(HKSAL.Id);
      if (!version) {
        throw Error(`There is no supported version for business transaction '${HKSAL.Id}`);
      }
      const account = version <= 6 ? nationalAccount(bankAccount) : internationalAccount(init, bankAccount);
      const hksal = {
        header: { segId: HKSAL.Id, segNr: 0, version },
        account,
        allAccounts: false
      };
      return [hksal];
    }
    handleResponse(response, clientResponse) {
      const hisal = response.findSegment(HISAL.Id);
      if (hisal) {
        clientResponse.balance = {
          date: hisal.balance.date,
          currency: hisal.currency,
          balance: balanceToValue(hisal.balance),
          notedBalance: hisal.notedBalance ? balanceToValue(hisal.notedBalance) : void 0,
          creditLimit: hisal.creditLimit?.value,
          availableAmount: hisal.availableAmount?.value
        };
      }
    }
  };
  function balanceToValue(balance) {
    return balance.creditDebit === CreditDebit.Credit ? balance.amount.value : -balance.amount.value;
  }

  // node_modules/lib-fints/dist/interactions/creditcardStatementInteraction.js
  var CreditCardStatementInteraction = class extends CustomerOrderInteraction {
    constructor(account, from) {
      super(DKKKU.Id, DIKKU.Id);
      __publicField(this, "account");
      __publicField(this, "from");
      this.account = account;
      this.from = from;
    }
    createSegments(init) {
      const bankAccount = init.getBankAccount(this.account);
      if (!init.isAccountTransactionSupported(this.account, this.segId)) {
        throw Error(`Account ${describeAccount(this.account)} does not support business transaction '${this.segId}'`);
      }
      const account = { ...bankAccount, iban: void 0 };
      const version = 2;
      const dkkku = {
        header: { segId: DKKKU.Id, segNr: 0, version },
        account,
        accountNumber: account.accountNumber,
        subAccountId: account.subAccountId,
        from: this.from
      };
      return [dkkku];
    }
    handleResponse(response, clientResponse) {
      function parseGermanFloat2(value) {
        const valueFloatStr = value.replaceAll(".", "").replaceAll(",", ".");
        return parseFloat(valueFloatStr);
      }
      const dikkuSegments = response.findAllSegments(DIKKU.Id);
      const dikku = dikkuSegments[0] ? {
        ...dikkuSegments[0],
        transactions: dikkuSegments.flatMap((segment) => segment.transactions ?? [])
      } : void 0;
      if (dikku) {
        const creditDebit = dikku.balance.creditDebit;
        const balanceAmount = dikku.balance.amount.value * (creditDebit === "D" ? -1 : 1);
        const balanceCurrency = dikku.balance.amount.currency;
        const balanceDateTime = dikku.balance.date;
        if (dikku.balance.time) {
          balanceDateTime.setUTCHours(dikku.balance.time.getUTCHours());
          balanceDateTime.setUTCMinutes(dikku.balance.time.getUTCMinutes());
          balanceDateTime.setUTCSeconds(dikku.balance.time.getUTCSeconds());
        }
        clientResponse.balance = {
          balance: balanceAmount,
          date: balanceDateTime,
          currency: balanceCurrency
        };
        clientResponse.statements = [];
        if (dikku.transactions) {
          for (let i = 0; i < dikku.transactions.length; i++) {
            const parts = dikku.transactions[i].split(":");
            const transactionDateStr = parts[1];
            const valueDateStr = parts[2];
            const currencyOrig = parts[5];
            const depositMarkerOrig = parts[6];
            const amountOrig = parseGermanFloat2(parts[4]) * (depositMarkerOrig === "D" ? -1 : 1);
            const exchangeRate = parseGermanFloat2(parts[7]);
            const currency = parts[9];
            const depositMarker = parts[10];
            const amount = parseGermanFloat2(parts[8]) * (depositMarker === "D" ? -1 : 1);
            const tYear = parseInt(transactionDateStr.substring(0, 4), 10);
            const tMonth = parseInt(transactionDateStr.substring(4, 6), 10);
            const tDay = parseInt(transactionDateStr.substring(6, 8), 10);
            const vYear = parseInt(valueDateStr.substring(0, 4), 10);
            const vMonth = parseInt(valueDateStr.substring(4, 6), 10);
            const vDay = parseInt(valueDateStr.substring(6, 8), 10);
            let purpose = "";
            let pIdx = 11;
            do {
              const partPurpose = parts[pIdx].trim();
              if (partPurpose === "J") {
                break;
              }
              purpose = purpose + partPurpose;
              if (purpose.endsWith("Betrag?")) {
                purpose = `${purpose.slice(0, purpose.length - 7)} Betrag `;
              } else if (purpose[purpose.length - 1] === "?") {
                purpose = `${purpose.slice(0, purpose.length - 1)} `;
              } else {
                break;
              }
              pIdx += 1;
            } while (pIdx < 21);
            const statement = {
              transactionDate: new Date(tYear, tMonth - 1, tDay),
              valueDate: new Date(vYear, vMonth - 1, vDay),
              currency,
              amount,
              purpose,
              originalCurrency: currencyOrig,
              originalAmount: amountOrig,
              exchangeRate
            };
            clientResponse.statements = clientResponse.statements.concat(statement);
          }
        }
      } else {
        clientResponse.statements = [];
      }
    }
  };

  // node_modules/lib-fints/dist/interactions/creditcardStatementInteractionHKKKU.js
  function splitGroup(raw) {
    const parts = [];
    let current = "";
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i];
      if (c === "?" && i + 1 < raw.length) {
        current += raw[i + 1];
        i++;
      } else if (c === ":") {
        parts.push(current);
        current = "";
      } else {
        current += c;
      }
    }
    parts.push(current);
    return parts;
  }
  function parseGermanFloat(value) {
    return Number.parseFloat(value.replaceAll(".", "").replaceAll(",", "."));
  }
  function parseDate(value) {
    if (!value || value.length < 8) {
      return void 0;
    }
    return new Date(Number.parseInt(value.substring(0, 4), 10), Number.parseInt(value.substring(4, 6), 10) - 1, Number.parseInt(value.substring(6, 8), 10));
  }
  function signed(value, creditDebit) {
    const amount = parseGermanFloat(value);
    return creditDebit === "D" ? -amount : amount;
  }
  var CreditCardStatementInteractionHKKKU = class extends CustomerOrderInteraction {
    constructor(account, from, to) {
      super(HKKKU.Id, HIKKU.Id);
      __publicField(this, "account");
      __publicField(this, "from");
      __publicField(this, "to");
      this.account = account;
      this.from = from;
      this.to = to;
    }
    createSegments(init) {
      const bankAccount = init.getBankAccount(this.account);
      if (!init.isAccountTransactionSupported(this.account, this.segId)) {
        throw Error(`Account ${describeAccount(this.account)} does not support business transaction '${this.segId}'`);
      }
      const params = init.getTransactionParameters(HKKKU.Id);
      const accountRequired = params?.accountRequired ?? true;
      const dateRangeAllowed = params?.dateRangeAllowed ?? true;
      const hkkku = {
        header: { segId: HKKKU.Id, segNr: 0, version: HKKKU.Version },
        account: accountRequired ? {
          iban: bankAccount.iban,
          bic: bankAccount.bic,
          accountNumber: bankAccount.accountNumber,
          subAccountId: bankAccount.subAccountId,
          bank: bankAccount.bank
        } : void 0,
        cardNumber: bankAccount.accountNumber,
        subAccountId: bankAccount.subAccountId,
        from: dateRangeAllowed ? this.from : void 0,
        to: dateRangeAllowed ? this.to : void 0
      };
      return [hkkku];
    }
    handleResponse(response, clientResponse) {
      const segments = response.findAllSegments(HIKKU.Id);
      clientResponse.statements = [];
      const first = segments[0];
      if (!first) {
        return;
      }
      if (first.balance) {
        const date = first.balance.date;
        if (first.balance.time) {
          date.setUTCHours(first.balance.time.getUTCHours());
          date.setUTCMinutes(first.balance.time.getUTCMinutes());
          date.setUTCSeconds(first.balance.time.getUTCSeconds());
        }
        clientResponse.balance = {
          balance: first.balance.amount.value * (first.balance.creditDebit === "D" ? -1 : 1),
          date,
          currency: first.balance.amount.currency
        };
      }
      for (const segment of segments) {
        for (const raw of segment.entries ?? []) {
          const p = splitGroup(raw);
          const bookingDate = parseDate(p[2]);
          const receiptDate = parseDate(p[1]);
          const transactionDate = bookingDate ?? receiptDate;
          if (!transactionDate) {
            continue;
          }
          const statement = {
            transactionDate,
            receiptDate,
            valueDate: parseDate(p[4]) ?? transactionDate,
            currency: p[10],
            amount: signed(p[9], p[11]),
            purpose: p.slice(12, 20).map((x) => x.trim()).filter((x) => x).join(" "),
            remoteName: p[21]?.trim() || void 0,
            country: p[20]?.trim() || void 0,
            originalCurrency: p[6] || void 0,
            originalAmount: p[5] ? signed(p[5], p[7]) : void 0,
            exchangeRate: p[8] ? parseGermanFloat(p[8]) : void 0,
            billed: p[23] === "J" ? true : p[23] === "N" ? false : void 0,
            reference: p[24] || void 0
          };
          clientResponse.statements.push(statement);
        }
      }
    }
  };

  // node_modules/lib-fints/dist/interactions/electronicStatementInteraction.js
  function toBytes(binary) {
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i) & 255;
    }
    return bytes;
  }
  var PDF_MAGIC = "%PDF";
  function unwrapBase64(bytes) {
    const text = new TextDecoder("latin1").decode(bytes);
    if (text.startsWith(PDF_MAGIC) || !/^[A-Za-z0-9+/\s]+={0,2}\s*$/.test(text)) {
      return bytes;
    }
    try {
      const decoded = RBuffer.from(text, "base64");
      return decoded.subarray(0, PDF_MAGIC.length).toString("latin1") === PDF_MAGIC ? new Uint8Array(decoded) : bytes;
    } catch {
      return bytes;
    }
  }
  var ElectronicStatementInteraction = class extends CustomerOrderInteraction {
    constructor(account, options = {}) {
      super(HKEKA.Id, HIEKA.Id);
      __publicField(this, "account");
      __publicField(this, "options");
      this.account = account;
      this.options = options;
    }
    createSegments(init) {
      const bankAccount = init.getBankAccount(this.account);
      const version = init.getMaxSupportedTransactionVersion(HKEKA.Id);
      if (!version) {
        throw Error(`There is no supported version for business transaction '${HKEKA.Id}'`);
      }
      const params = init.getTransactionParameters(HKEKA.Id);
      const format = this.options.format ?? params?.supportedFormats?.[0];
      const hkeka = {
        header: { segId: HKEKA.Id, segNr: 0, version },
        account: version <= 3 ? nationalAccount(bankAccount) : internationalAccount(init, bankAccount),
        statementFormat: format,
        statementNumber: this.options.number,
        statementYear: this.options.year,
        maxEntries: this.options.maxEntries,
        offset: this.options.offset
      };
      return [hkeka];
    }
    handleResponse(response, clientResponse) {
      const segments = response.findAllSegments(HIEKA.Id);
      clientResponse.statements = segments.map((hieka) => {
        const names = [hieka.name, hieka.name2, hieka.name3].filter((name) => !!name);
        return {
          format: hieka.format,
          from: hieka.timeRange?.from,
          to: hieka.timeRange?.to,
          date: hieka.date,
          year: hieka.year,
          number: hieka.number,
          document: unwrapBase64(toBytes(hieka.booked ?? "")),
          closingInfo: hieka.closingInfo,
          conditionsInfo: hieka.conditionsInfo,
          advertisement: hieka.advertisement,
          iban: hieka.iban,
          bic: hieka.bic,
          accountName: names.length > 0 ? names.join(" ") : void 0,
          receipt: hieka.receipt
        };
      });
      clientResponse.nextOffset = clientResponse.bankAnswers.find((answer) => answer.code === 3040)?.params?.[0];
    }
  };

  // node_modules/lib-fints/dist/mt535parser.js
  var Mt535Parser = class {
    constructor(rawData) {
      __publicField(this, "rawData");
      this.rawData = rawData;
    }
    parse() {
      const result = {
        holdings: []
      };
      const tokens2 = this.rawData.split(/^:(\d{2}[A-Z]?):/m);
      const fields = [];
      for (let i = 1; i < tokens2.length; i += 2) {
        const tag = tokens2[i];
        const value = tokens2[i + 1]?.trim() || "";
        fields.push({ tag, value });
      }
      const sequences = [];
      let currentSequence = "";
      let currentHolding = null;
      for (let i = 0; i < fields.length; i++) {
        const field = fields[i];
        switch (field.tag) {
          case "16R":
            currentSequence = field.value;
            sequences.push(currentSequence);
            if (currentSequence === "FIN") {
              currentHolding = {};
              result.holdings.push(currentHolding);
            }
            break;
          case "16S":
            sequences.pop();
            currentSequence = sequences[sequences.length - 1] || "";
            break;
          case "19A": {
            const match = field.value.match(/:HOL[DPS]\/\/([A-Z]{3})(-?\d+(,\d*)?)/);
            if (match) {
              if (currentSequence === "ADDINFO") {
                result.currency = match[1];
                result.totalValue = parseFloat(match[2].replace(",", "."));
              } else if (currentSequence === "FIN" && currentHolding) {
                if (currentHolding.currency !== "%") {
                  currentHolding.currency = match[1];
                }
                currentHolding.value = parseFloat(match[2].replace(",", "."));
              }
            }
            break;
          }
          case "35B":
            if (currentHolding) {
              let lastIndex = 0;
              let match = field.value.match(/^ISIN (\w{12})/);
              if (match) {
                currentHolding.isin = match[1];
                lastIndex = match[0].length;
              }
              match = field.value.match(/\/[A-Z]{2}\/(\w*?)$/m);
              if (match) {
                currentHolding.wkn = match[1].trim();
                lastIndex = (match.index ?? 0) + match[0].length;
              }
              currentHolding.name = field.value.substring(lastIndex).trim().replaceAll("\r\n", "/").trim();
            }
            break;
          case "70E":
            if (currentHolding) {
              const match = field.value.match(/:HOLD\/\/\d(.*?)\+(.*?)\+(.*?)\+(.*?)\+(\d{4})(\d{2})(\d{2}).*?\d([\d,]+)\+([A-Z]{3})/s);
              if (match) {
                currentHolding.acquisitionDate = /* @__PURE__ */ new Date(`${match[5]}-${match[6]}-${match[7]}T12:00`);
                currentHolding.acquisitionPrice = parseFloat(match[8].replace(",", "."));
              }
            }
            break;
          case "93B":
            if (currentHolding) {
              const match = field.value.match(/:AGGR\/\/UNIT\/([\d,]+)/);
              if (match) {
                currentHolding.amount = parseFloat(match[1].replace(",", "."));
              }
            }
            break;
          case "90A":
            if (currentHolding) {
              const match = field.value.match(/:.*?\/\/.*?\/([\d,]+)/);
              if (match) {
                currentHolding.price = parseFloat(match[1].replace(",", ".")) / 100;
                currentHolding.currency = "%";
              }
            }
            break;
          case "90B":
            if (currentHolding) {
              const match = field.value.match(/:.*?\/\/.*?\/([A-Z]{3})([\d,]+)/);
              if (match) {
                currentHolding.price = parseFloat(match[2].replace(",", "."));
                currentHolding.currency = match[1];
              }
            }
            break;
          case "98A":
            if (currentHolding) {
              const matchDate = field.value.match(/(\d{4})(\d{2})(\d{2})/);
              if (matchDate) {
                currentHolding.date = /* @__PURE__ */ new Date(`${matchDate[1]}-${matchDate[2]}-${matchDate[3]}T12:00`);
              }
            }
            break;
          case "98C":
            if (currentHolding) {
              const matchDate = field.value.match(/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/);
              if (matchDate) {
                currentHolding.date = /* @__PURE__ */ new Date(`${matchDate[1]}-${matchDate[2]}-${matchDate[3]}T${matchDate[4]}:${matchDate[5]}:${matchDate[6]}`);
              }
            }
            break;
          case "70C":
            if (currentHolding) {
              const cleanBlock = field.value.replace(/^:SUBB\/\//, "");
              const lines = cleanBlock.split(/\r?\n/);
              let name = "";
              for (const line of lines) {
                const trimmed = line.trim();
                if (trimmed.startsWith("1")) {
                  name = trimmed.substring(1).trim();
                }
                if (trimmed.startsWith("2")) {
                  name += ` /${trimmed.substring(1).trim()}`;
                }
                const matchLine3 = trimmed.match(/^3\s*([A-Z0-9]{3,4})\s+(?<price>[\d.]+)(?<currency>[A-Z]{3})\s+(?<timestamp>[\d\-T:.]+)/);
                if (matchLine3) {
                  currentHolding.price = parseFloat(matchLine3.groups?.price || "0");
                  currentHolding.currency = matchLine3.groups?.currency || "";
                  currentHolding.date = new Date(matchLine3.groups?.timestamp || "");
                }
              }
              if (!currentHolding.name && name) {
                currentHolding.name = name;
              }
            }
            break;
        }
      }
      return result;
    }
  };

  // node_modules/lib-fints/dist/interactions/portfolioInteraction.js
  var PortfolioInteraction = class extends CustomerOrderInteraction {
    constructor(account, currency, priceQuality, maxEntries, paginationMarker) {
      super(HKWPD.Id, HIWPD.Id);
      __publicField(this, "account");
      __publicField(this, "currency");
      __publicField(this, "priceQuality");
      __publicField(this, "maxEntries");
      __publicField(this, "paginationMarker");
      this.account = account;
      this.currency = currency;
      this.priceQuality = priceQuality;
      this.maxEntries = maxEntries;
      this.paginationMarker = paginationMarker;
    }
    createSegments(config) {
      const bankAccount = config.getBankAccount(this.account);
      if (!config.isAccountTransactionSupported(this.account, this.segId)) {
        throw Error(`Account ${describeAccount(this.account)} does not support business transaction '${this.segId}'`);
      }
      const depotAccount = nationalAccount(bankAccount);
      const version = config.getMaxSupportedTransactionVersion(HKWPD.Id);
      if (!version) {
        throw Error(`There is no supported version for business transaction '${HKWPD.Id}'`);
      }
      const hkwpd = {
        header: { segId: HKWPD.Id, segNr: 0, version },
        depot: depotAccount,
        currency: this.currency,
        priceQuality: this.priceQuality,
        maxEntries: this.maxEntries,
        paginationMarker: this.paginationMarker
      };
      return [hkwpd];
    }
    handleResponse(response, clientResponse) {
      const portfolioStatement = response.findAllSegments(HIWPD.Id).map((segment) => segment.portfolioStatement).filter((statement) => !!statement).join("");
      if (portfolioStatement) {
        try {
          const parser = new Mt535Parser(portfolioStatement);
          clientResponse.portfolioStatement = parser.parse();
        } catch (error) {
          console.warn("Failed to parse MT535 portfolio statement:", error);
          clientResponse.rawMT535Data = portfolioStatement;
        }
      }
    }
  };

  // node_modules/fast-xml-parser/src/util.js
  var nameStartChar = ":A-Za-z_\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD";
  var nameChar = nameStartChar + "\\-.\\d\\u00B7\\u0300-\\u036F\\u203F-\\u2040";
  var nameRegexp = "[" + nameStartChar + "][" + nameChar + "]*";
  var regexName = new RegExp("^" + nameRegexp + "$");
  function getAllMatches(string, regex) {
    const matches = [];
    let match = regex.exec(string);
    while (match) {
      const allmatches = [];
      allmatches.startIndex = regex.lastIndex - match[0].length;
      const len = match.length;
      for (let index = 0; index < len; index++) {
        allmatches.push(match[index]);
      }
      matches.push(allmatches);
      match = regex.exec(string);
    }
    return matches;
  }
  var isName = function(string) {
    const match = regexName.exec(string);
    return !(match === null || typeof match === "undefined");
  };
  function isExist(v) {
    return typeof v !== "undefined";
  }
  var DANGEROUS_PROPERTY_NAMES = [
    // '__proto__',
    // 'constructor',
    // 'prototype',
    "hasOwnProperty",
    "toString",
    "valueOf",
    "__defineGetter__",
    "__defineSetter__",
    "__lookupGetter__",
    "__lookupSetter__"
  ];
  var criticalProperties = ["__proto__", "constructor", "prototype"];

  // node_modules/fast-xml-parser/src/validator.js
  var defaultOptions = {
    allowBooleanAttributes: false,
    //A tag can have attributes without any value
    unpairedTags: []
  };
  function validate(xmlData, options) {
    options = Object.assign({}, defaultOptions, options);
    const tags = [];
    let tagFound = false;
    let reachedRoot = false;
    if (xmlData[0] === "\uFEFF") {
      xmlData = xmlData.substr(1);
    }
    for (let i = 0; i < xmlData.length; i++) {
      if (xmlData[i] === "<" && xmlData[i + 1] === "?") {
        i += 2;
        i = readPI(xmlData, i);
        if (i.err) return i;
      } else if (xmlData[i] === "<") {
        let tagStartPos = i;
        i++;
        if (xmlData[i] === "!") {
          i = readCommentAndCDATA(xmlData, i);
          continue;
        } else {
          let closingTag = false;
          if (xmlData[i] === "/") {
            closingTag = true;
            i++;
          }
          let tagName = "";
          for (; i < xmlData.length && xmlData[i] !== ">" && xmlData[i] !== " " && xmlData[i] !== "	" && xmlData[i] !== "\n" && xmlData[i] !== "\r"; i++) {
            tagName += xmlData[i];
          }
          tagName = tagName.trim();
          if (tagName[tagName.length - 1] === "/") {
            tagName = tagName.substring(0, tagName.length - 1);
            i--;
          }
          if (!validateTagName(tagName)) {
            let msg;
            if (tagName.trim().length === 0) {
              msg = "Invalid space after '<'.";
            } else {
              msg = "Tag '" + tagName + "' is an invalid name.";
            }
            return getErrorObject("InvalidTag", msg, getLineNumberForPosition(xmlData, i));
          }
          const result = readAttributeStr(xmlData, i);
          if (result === false) {
            return getErrorObject("InvalidAttr", "Attributes for '" + tagName + "' have open quote.", getLineNumberForPosition(xmlData, i));
          }
          let attrStr = result.value;
          i = result.index;
          if (attrStr[attrStr.length - 1] === "/") {
            const attrStrStart = i - attrStr.length;
            attrStr = attrStr.substring(0, attrStr.length - 1);
            const isValid = validateAttributeString(attrStr, options);
            if (isValid === true) {
              tagFound = true;
            } else {
              return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, attrStrStart + isValid.err.line));
            }
          } else if (closingTag) {
            if (!result.tagClosed) {
              return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' doesn't have proper closing.", getLineNumberForPosition(xmlData, i));
            } else if (attrStr.trim().length > 0) {
              return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' can't have attributes or invalid starting.", getLineNumberForPosition(xmlData, tagStartPos));
            } else if (tags.length === 0) {
              return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' has not been opened.", getLineNumberForPosition(xmlData, tagStartPos));
            } else {
              const otg = tags.pop();
              if (tagName !== otg.tagName) {
                let openPos = getLineNumberForPosition(xmlData, otg.tagStartPos);
                return getErrorObject(
                  "InvalidTag",
                  "Expected closing tag '" + otg.tagName + "' (opened in line " + openPos.line + ", col " + openPos.col + ") instead of closing tag '" + tagName + "'.",
                  getLineNumberForPosition(xmlData, tagStartPos)
                );
              }
              if (tags.length == 0) {
                reachedRoot = true;
              }
            }
          } else {
            const isValid = validateAttributeString(attrStr, options);
            if (isValid !== true) {
              return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, i - attrStr.length + isValid.err.line));
            }
            if (reachedRoot === true) {
              return getErrorObject("InvalidXml", "Multiple possible root nodes found.", getLineNumberForPosition(xmlData, i));
            } else if (options.unpairedTags.indexOf(tagName) !== -1) {
            } else {
              tags.push({ tagName, tagStartPos });
            }
            tagFound = true;
          }
          for (i++; i < xmlData.length; i++) {
            if (xmlData[i] === "<") {
              if (xmlData[i + 1] === "!") {
                i++;
                i = readCommentAndCDATA(xmlData, i);
                continue;
              } else if (xmlData[i + 1] === "?") {
                i = readPI(xmlData, ++i);
                if (i.err) return i;
              } else {
                break;
              }
            } else if (xmlData[i] === "&") {
              const afterAmp = validateAmpersand(xmlData, i);
              if (afterAmp == -1)
                return getErrorObject("InvalidChar", "char '&' is not expected.", getLineNumberForPosition(xmlData, i));
              i = afterAmp;
            } else {
              if (reachedRoot === true && !isWhiteSpace(xmlData[i])) {
                return getErrorObject("InvalidXml", "Extra text at the end", getLineNumberForPosition(xmlData, i));
              }
            }
          }
          if (xmlData[i] === "<") {
            i--;
          }
        }
      } else {
        if (isWhiteSpace(xmlData[i])) {
          continue;
        }
        return getErrorObject("InvalidChar", "char '" + xmlData[i] + "' is not expected.", getLineNumberForPosition(xmlData, i));
      }
    }
    if (!tagFound) {
      return getErrorObject("InvalidXml", "Start tag expected.", 1);
    } else if (tags.length == 1) {
      return getErrorObject("InvalidTag", "Unclosed tag '" + tags[0].tagName + "'.", getLineNumberForPosition(xmlData, tags[0].tagStartPos));
    } else if (tags.length > 0) {
      return getErrorObject("InvalidXml", "Invalid '" + JSON.stringify(tags.map((t) => t.tagName), null, 4).replace(/\r?\n/g, "") + "' found.", { line: 1, col: 1 });
    }
    return true;
  }
  function isWhiteSpace(char) {
    return char === " " || char === "	" || char === "\n" || char === "\r";
  }
  function readPI(xmlData, i) {
    const start = i;
    for (; i < xmlData.length; i++) {
      if (xmlData[i] == "?" || xmlData[i] == " ") {
        const tagname = xmlData.substr(start, i - start);
        if (i > 5 && tagname === "xml") {
          return getErrorObject("InvalidXml", "XML declaration allowed only at the start of the document.", getLineNumberForPosition(xmlData, i));
        } else if (xmlData[i] == "?" && xmlData[i + 1] == ">") {
          i++;
          break;
        } else {
          continue;
        }
      }
    }
    return i;
  }
  function readCommentAndCDATA(xmlData, i) {
    if (xmlData.length > i + 5 && xmlData[i + 1] === "-" && xmlData[i + 2] === "-") {
      for (i += 3; i < xmlData.length; i++) {
        if (xmlData[i] === "-" && xmlData[i + 1] === "-" && xmlData[i + 2] === ">") {
          i += 2;
          break;
        }
      }
    } else if (xmlData.length > i + 8 && xmlData[i + 1] === "D" && xmlData[i + 2] === "O" && xmlData[i + 3] === "C" && xmlData[i + 4] === "T" && xmlData[i + 5] === "Y" && xmlData[i + 6] === "P" && xmlData[i + 7] === "E") {
      let angleBracketsCount = 1;
      for (i += 8; i < xmlData.length; i++) {
        if (xmlData[i] === "<") {
          angleBracketsCount++;
        } else if (xmlData[i] === ">") {
          angleBracketsCount--;
          if (angleBracketsCount === 0) {
            break;
          }
        }
      }
    } else if (xmlData.length > i + 9 && xmlData[i + 1] === "[" && xmlData[i + 2] === "C" && xmlData[i + 3] === "D" && xmlData[i + 4] === "A" && xmlData[i + 5] === "T" && xmlData[i + 6] === "A" && xmlData[i + 7] === "[") {
      for (i += 8; i < xmlData.length; i++) {
        if (xmlData[i] === "]" && xmlData[i + 1] === "]" && xmlData[i + 2] === ">") {
          i += 2;
          break;
        }
      }
    }
    return i;
  }
  var doubleQuote = '"';
  var singleQuote = "'";
  function readAttributeStr(xmlData, i) {
    let attrStr = "";
    let startChar = "";
    let tagClosed = false;
    for (; i < xmlData.length; i++) {
      if (xmlData[i] === doubleQuote || xmlData[i] === singleQuote) {
        if (startChar === "") {
          startChar = xmlData[i];
        } else if (startChar !== xmlData[i]) {
        } else {
          startChar = "";
        }
      } else if (xmlData[i] === ">") {
        if (startChar === "") {
          tagClosed = true;
          break;
        }
      }
      attrStr += xmlData[i];
    }
    if (startChar !== "") {
      return false;
    }
    return {
      value: attrStr,
      index: i,
      tagClosed
    };
  }
  function scanAttributeTokens(attrStr) {
    const tokens2 = [];
    const len = attrStr.length;
    let i = 0;
    while (i < len) {
      const tokenStart = i;
      while (i < len && isWhiteSpace(attrStr[i])) i++;
      if (i >= len) break;
      if (attrStr[i] === "=") {
        i++;
        continue;
      }
      const leadingWs = attrStr.slice(tokenStart, i);
      const nameStart = i;
      while (i < len && !isWhiteSpace(attrStr[i]) && attrStr[i] !== "=") i++;
      const name = attrStr.slice(nameStart, i);
      let equalsGroup;
      let j = i;
      while (j < len && isWhiteSpace(attrStr[j])) j++;
      if (j < len && attrStr[j] === "=") {
        equalsGroup = attrStr.slice(i, j + 1);
        i = j + 1;
      }
      let quoteChar;
      let value;
      let k = i;
      while (k < len && isWhiteSpace(attrStr[k])) k++;
      if (k < len && (attrStr[k] === '"' || attrStr[k] === "'")) {
        const valueStart = k + 1;
        const closeIdx = attrStr.indexOf(attrStr[k], valueStart);
        if (closeIdx !== -1) {
          quoteChar = attrStr[k];
          value = attrStr.slice(valueStart, closeIdx);
          i = closeIdx + 1;
        }
      }
      const token = { startIndex: tokenStart };
      token[1] = leadingWs;
      token[2] = name;
      token[3] = equalsGroup;
      token[4] = quoteChar !== void 0 ? true : void 0;
      token[5] = quoteChar;
      token[6] = value;
      tokens2.push(token);
    }
    return tokens2;
  }
  function validateAttributeString(attrStr, options) {
    const matches = scanAttributeTokens(attrStr);
    const attrNames = {};
    for (let i = 0; i < matches.length; i++) {
      if (matches[i][1].length === 0) {
        return getErrorObject("InvalidAttr", "Attribute '" + matches[i][2] + "' has no space in starting.", getPositionFromMatch(matches[i]));
      } else if (matches[i][3] !== void 0 && matches[i][4] === void 0) {
        return getErrorObject("InvalidAttr", "Attribute '" + matches[i][2] + "' is without value.", getPositionFromMatch(matches[i]));
      } else if (matches[i][3] === void 0 && !options.allowBooleanAttributes) {
        return getErrorObject("InvalidAttr", "boolean attribute '" + matches[i][2] + "' is not allowed.", getPositionFromMatch(matches[i]));
      }
      const attrName = matches[i][2];
      if (!validateAttrName(attrName)) {
        return getErrorObject("InvalidAttr", "Attribute '" + attrName + "' is an invalid name.", getPositionFromMatch(matches[i]));
      }
      if (!Object.prototype.hasOwnProperty.call(attrNames, attrName)) {
        attrNames[attrName] = 1;
      } else {
        return getErrorObject("InvalidAttr", "Attribute '" + attrName + "' is repeated.", getPositionFromMatch(matches[i]));
      }
    }
    return true;
  }
  function validateNumberAmpersand(xmlData, i) {
    let re = /\d/;
    if (xmlData[i] === "x") {
      i++;
      re = /[\da-fA-F]/;
    }
    for (; i < xmlData.length; i++) {
      if (xmlData[i] === ";")
        return i;
      if (!xmlData[i].match(re))
        break;
    }
    return -1;
  }
  function validateAmpersand(xmlData, i) {
    i++;
    if (xmlData[i] === ";")
      return -1;
    if (xmlData[i] === "#") {
      i++;
      return validateNumberAmpersand(xmlData, i);
    }
    let count = 0;
    for (; i < xmlData.length; i++, count++) {
      if (xmlData[i].match(/\w/) && count < 20)
        continue;
      if (xmlData[i] === ";")
        break;
      return -1;
    }
    return i;
  }
  function getErrorObject(code, message, lineNumber) {
    return {
      err: {
        code,
        msg: message,
        line: lineNumber.line || lineNumber,
        col: lineNumber.col
      }
    };
  }
  function validateAttrName(attrName) {
    return isName(attrName);
  }
  function validateTagName(tagname) {
    return isName(tagname);
  }
  function getLineNumberForPosition(xmlData, index) {
    const lines = xmlData.substring(0, index).split(/\r?\n/);
    return {
      line: lines.length,
      // column number is last line's length + 1, because column numbering starts at 1:
      col: lines[lines.length - 1].length + 1
    };
  }
  function getPositionFromMatch(match) {
    return match.startIndex + match[1].length;
  }

  // node_modules/@nodable/entities/src/entities.js
  var CURRENCY = {
    cent: "\xA2",
    pound: "\xA3",
    curren: "\xA4",
    yen: "\xA5",
    euro: "\u20AC",
    dollar: "$",
    fnof: "\u0192",
    inr: "\u20B9",
    af: "\u060B",
    birr: "\u1265\u122D",
    peso: "\u20B1",
    rub: "\u20BD",
    won: "\u20A9",
    yuan: "\xA5",
    cedil: "\xB8"
  };
  var XML = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    quot: '"'
  };
  var COMMON_HTML = {
    nbsp: "\xA0",
    copy: "\xA9",
    reg: "\xAE",
    trade: "\u2122",
    mdash: "\u2014",
    ndash: "\u2013",
    hellip: "\u2026",
    laquo: "\xAB",
    raquo: "\xBB",
    lsquo: "\u2018",
    rsquo: "\u2019",
    ldquo: "\u201C",
    rdquo: "\u201D",
    bull: "\u2022",
    para: "\xB6",
    sect: "\xA7",
    deg: "\xB0",
    frac12: "\xBD",
    frac14: "\xBC",
    frac34: "\xBE"
  };

  // node_modules/@nodable/entities/src/EntityDecoder.js
  var ENTITY_ACTION = Object.freeze({
    /** Resolve and expand the entity normally. */
    ALLOW: "allow",
    /** Silently skip this entity — it will not be registered. */
    BLOCK: "block",
    /** Throw an error, aborting entity registration entirely. */
    THROW: "throw"
  });
  var SPECIAL_CHARS = new Set("!?\\\\/[]$%{}^&*()<>|+");
  function validateEntityName(name) {
    if (name[0] === "#") {
      throw new Error(`[EntityReplacer] Invalid character '#' in entity name: "${name}"`);
    }
    for (const ch of name) {
      if (SPECIAL_CHARS.has(ch)) {
        throw new Error(`[EntityReplacer] Invalid character '${ch}' in entity name: "${name}"`);
      }
    }
    return name;
  }
  function mergeEntityMaps(...maps) {
    const out = /* @__PURE__ */ Object.create(null);
    for (const map of maps) {
      if (!map) continue;
      for (const key of Object.keys(map)) {
        const raw = map[key];
        if (typeof raw === "string") {
          out[key] = raw;
        } else if (raw && typeof raw === "object" && raw.val !== void 0) {
          const val = raw.val;
          if (typeof val === "string") {
            out[key] = val;
          }
        }
      }
    }
    return out;
  }
  var LIMIT_TIER_EXTERNAL = "external";
  var LIMIT_TIER_BASE = "base";
  var LIMIT_TIER_ALL = "all";
  function parseLimitTiers(raw) {
    if (!raw || raw === LIMIT_TIER_EXTERNAL) return /* @__PURE__ */ new Set([LIMIT_TIER_EXTERNAL]);
    if (raw === LIMIT_TIER_ALL) return /* @__PURE__ */ new Set([LIMIT_TIER_ALL]);
    if (raw === LIMIT_TIER_BASE) return /* @__PURE__ */ new Set([LIMIT_TIER_BASE]);
    if (Array.isArray(raw)) return new Set(raw);
    return /* @__PURE__ */ new Set([LIMIT_TIER_EXTERNAL]);
  }
  var NCR_LEVEL = Object.freeze({ allow: 0, leave: 1, remove: 2, throw: 3 });
  var XML10_ALLOWED_C0 = /* @__PURE__ */ new Set([9, 10, 13]);
  function parseNCRConfig(ncr) {
    if (!ncr) {
      return { xmlVersion: 1, onLevel: NCR_LEVEL.allow, nullLevel: NCR_LEVEL.remove };
    }
    const xmlVersion = ncr.xmlVersion === 1.1 ? 1.1 : 1;
    const onLevel = NCR_LEVEL[ncr.onNCR] ?? NCR_LEVEL.allow;
    const nullLevel = NCR_LEVEL[ncr.nullNCR] ?? NCR_LEVEL.remove;
    const clampedNull = Math.max(nullLevel, NCR_LEVEL.remove);
    return { xmlVersion, onLevel, nullLevel: clampedNull };
  }
  var EntityDecoder = class {
    /**
     * @param {object} [options]
     * @param {object|null}  [options.namedEntities]        — extra named entities merged into base map
     * @param {object}  [options.limit]                 — security limits
     * @param {number}       [options.limit.maxTotalExpansions=0]  — 0 = unlimited
     * @param {number}       [options.limit.maxExpandedLength=0]   — 0 = unlimited
     * @param {'external'|'base'|'all'|string[]} [options.limit.applyLimitsTo='external']
     *   Which entity tiers count against the security limits:
     *   - 'external' (default) — only input/runtime + persistent external entities
     *   - 'base'               — only DEFAULT_XML_ENTITIES + namedEntities
     *   - 'all'                — every entity regardless of tier
     *   - string[]             — explicit combination, e.g. ['external', 'base']
     * @param {((resolved: string, original: string) => string)|null} [options.postCheck=null]
     * @param {string[]} [options.remove=[]] — entity names (e.g. ['nbsp', '#13']) to delete (replace with empty string)
     * @param {string[]} [options.leave=[]]  — entity names to keep as literal (unchanged in output)
     * @param {object}   [options.ncr]       — Numeric Character Reference controls
     * @param {1.0|1.1}  [options.ncr.xmlVersion=1.0]
     *   XML version governing which codepoint ranges are restricted:
     *   - 1.0 — C0 controls U+0001–U+001F (except U+0009/000A/000D) are prohibited
     *   - 1.1 — C0 controls are allowed when written as NCRs; C1 (U+007F–U+009F) decoded as-is
     * @param {'allow'|'leave'|'remove'|'throw'} [options.ncr.onNCR='allow']
     *   Base action for numeric references. Severity order: allow < leave < remove < throw.
     *   For codepoint ranges that carry a minimum level (surrogates → remove, XML 1.0 C0 → remove),
     *   the effective action is max(onNCR, rangeMinimum).
     * @param {'remove'|'throw'} [options.ncr.nullNCR='remove']
     *   Action for U+0000 (null). 'allow' and 'leave' are clamped to 'remove' since null is never safe.
     * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} [options.onExternalEntity=null]
     *   Hook called when an external entity is registered via `setExternalEntities()` or
     *   `addExternalEntity()`. Return `ENTITY_ACTION.ALLOW` to accept the entity,
     *   `ENTITY_ACTION.BLOCK` to silently skip it, or `ENTITY_ACTION.THROW` to abort with an error.
     * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} [options.onInputEntity=null]
     *   Hook called when an input entity is registered via `addInputEntities()`. Return
     *   `ENTITY_ACTION.ALLOW` to accept, `ENTITY_ACTION.BLOCK` to silently skip, or
     *   `ENTITY_ACTION.THROW` to abort with an error.
     */
    constructor(options = {}) {
      this._limit = options.limit || {};
      this._maxTotalExpansions = this._limit.maxTotalExpansions || 0;
      this._maxExpandedLength = this._limit.maxExpandedLength || 0;
      this._postCheck = typeof options.postCheck === "function" ? options.postCheck : (r) => r;
      this._limitTiers = parseLimitTiers(this._limit.applyLimitsTo ?? LIMIT_TIER_EXTERNAL);
      this._numericAllowed = options.numericAllowed ?? true;
      this._baseMap = mergeEntityMaps(XML, options.namedEntities || null);
      this._externalMap = /* @__PURE__ */ Object.create(null);
      this._inputMap = /* @__PURE__ */ Object.create(null);
      this._totalExpansions = 0;
      this._expandedLength = 0;
      this._removeSet = new Set(options.remove && Array.isArray(options.remove) ? options.remove : []);
      this._leaveSet = new Set(options.leave && Array.isArray(options.leave) ? options.leave : []);
      const ncrCfg = parseNCRConfig(options.ncr);
      this._ncrXmlVersion = ncrCfg.xmlVersion;
      this._ncrOnLevel = ncrCfg.onLevel;
      this._ncrNullLevel = ncrCfg.nullLevel;
      this._onExternalEntity = typeof options.onExternalEntity === "function" ? options.onExternalEntity : null;
      this._onInputEntity = typeof options.onInputEntity === "function" ? options.onInputEntity : null;
    }
    // -------------------------------------------------------------------------
    // Private: registration hook dispatch
    // -------------------------------------------------------------------------
    /**
     * Invoke a registration hook for a single entity name/value pair.
     * Returns true when the entity should be accepted, false when it should be
     * silently skipped (BLOCK), and throws when the hook returns THROW.
     *
     * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} hook
     * @param {string} name
     * @param {string} value
     * @param {string} context  — used in error messages ('external' | 'input')
     * @returns {boolean}  true = accept, false = skip
     */
    _applyRegistrationHook(hook, name, value, context) {
      if (!hook) return true;
      const action = hook(name, value);
      if (action === ENTITY_ACTION.BLOCK) return false;
      if (action === ENTITY_ACTION.THROW) {
        throw new Error(
          `[EntityDecoder] Registration of ${context} entity "&${name};" was rejected by hook`
        );
      }
      return true;
    }
    // -------------------------------------------------------------------------
    // Persistent external entity registration
    // -------------------------------------------------------------------------
    /**
     * Replace the full set of persistent external entities.
     * All keys are validated — throws on invalid characters.
     * If `onExternalEntity` is set, it is called once per entry; entries that
     * return `ENTITY_ACTION.BLOCK` are silently omitted, `ENTITY_ACTION.THROW`
     * aborts the whole call.
     * @param {Record<string, string | { regex?: RegExp, val: string }>} map
     */
    setExternalEntities(map) {
      if (map) {
        for (const key of Object.keys(map)) {
          validateEntityName(key);
        }
      }
      if (!this._onExternalEntity) {
        this._externalMap = mergeEntityMaps(map);
        return;
      }
      const flat = mergeEntityMaps(map);
      const filtered = /* @__PURE__ */ Object.create(null);
      for (const [name, value] of Object.entries(flat)) {
        if (this._applyRegistrationHook(this._onExternalEntity, name, value, "external")) {
          filtered[name] = value;
        }
      }
      this._externalMap = filtered;
    }
    /**
     * Add a single persistent external entity.
     * If `onExternalEntity` is set it is called before the entity is stored;
     * `ENTITY_ACTION.BLOCK` silently skips storage, `ENTITY_ACTION.THROW` raises.
     * @param {string} key
     * @param {string} value
     */
    addExternalEntity(key, value) {
      validateEntityName(key);
      if (typeof value === "string" && value.indexOf("&") === -1) {
        if (this._applyRegistrationHook(this._onExternalEntity, key, value, "external")) {
          this._externalMap[key] = value;
        }
      }
    }
    // -------------------------------------------------------------------------
    // Input / runtime entity registration (per document)
    // -------------------------------------------------------------------------
    /**
     * Inject DOCTYPE entities for the current document.
     * Also resets per-document expansion counters.
     * If `onInputEntity` is set it is called once per entry; entries returning
     * `ENTITY_ACTION.BLOCK` are silently omitted, `ENTITY_ACTION.THROW` aborts.
     * @param {Record<string, string | { regx?: RegExp, regex?: RegExp, val: string }>} map
     */
    addInputEntities(map) {
      this._totalExpansions = 0;
      this._expandedLength = 0;
      if (!this._onInputEntity) {
        this._inputMap = mergeEntityMaps(map);
        return;
      }
      const flat = mergeEntityMaps(map);
      const filtered = /* @__PURE__ */ Object.create(null);
      for (const [name, value] of Object.entries(flat)) {
        if (this._applyRegistrationHook(this._onInputEntity, name, value, "input")) {
          filtered[name] = value;
        }
      }
      this._inputMap = filtered;
    }
    // -------------------------------------------------------------------------
    // Per-document reset
    // -------------------------------------------------------------------------
    /**
     * Wipe input/runtime entities and reset counters.
     * Call this before processing each new document.
     * @returns {this}
     */
    reset() {
      this._inputMap = /* @__PURE__ */ Object.create(null);
      this._totalExpansions = 0;
      this._expandedLength = 0;
      return this;
    }
    // -------------------------------------------------------------------------
    // XML version (can be set after construction, e.g. once parser reads <?xml?>)
    // -------------------------------------------------------------------------
    /**
     * Update the XML version used for NCR classification.
     * Call this as soon as the document's `<?xml version="...">` declaration is parsed.
     * @param {1.0|1.1|number} version
     */
    setXmlVersion(version) {
      this._ncrXmlVersion = version === 1.1 ? 1.1 : 1;
    }
    // -------------------------------------------------------------------------
    // Primary API
    // -------------------------------------------------------------------------
    /**
     * Replace all entity references in `str` in a single pass.
     *
     * @param {string} str
     * @returns {string}
     */
    decode(str) {
      if (typeof str !== "string" || str.length === 0) return str;
      if (str.indexOf("&") === -1) return str;
      const original = str;
      const chunks = [];
      const len = str.length;
      let last = 0;
      let i = 0;
      const limitExpansions = this._maxTotalExpansions > 0;
      const limitLength = this._maxExpandedLength > 0;
      const checkLimits = limitExpansions || limitLength;
      while (i < len) {
        if (str.charCodeAt(i) !== 38) {
          i++;
          continue;
        }
        let j = i + 1;
        while (j < len && str.charCodeAt(j) !== 59 && j - i <= 32) j++;
        if (j >= len || str.charCodeAt(j) !== 59) {
          i++;
          continue;
        }
        const token = str.slice(i + 1, j);
        if (token.length === 0) {
          i++;
          continue;
        }
        let replacement;
        let tier;
        if (this._removeSet.has(token)) {
          replacement = "";
          if (tier === void 0) {
            tier = LIMIT_TIER_EXTERNAL;
          }
        } else if (this._leaveSet.has(token)) {
          i++;
          continue;
        } else if (token.charCodeAt(0) === 35) {
          const ncrResult = this._resolveNCR(token);
          if (ncrResult === void 0) {
            i++;
            continue;
          }
          replacement = ncrResult;
          tier = LIMIT_TIER_BASE;
        } else {
          const resolved = this._resolveName(token);
          replacement = resolved?.value;
          tier = resolved?.tier;
        }
        if (replacement === void 0) {
          i++;
          continue;
        }
        if (i > last) chunks.push(str.slice(last, i));
        chunks.push(replacement);
        last = j + 1;
        i = last;
        if (checkLimits && this._tierCounts(tier)) {
          if (limitExpansions) {
            this._totalExpansions++;
            if (this._totalExpansions > this._maxTotalExpansions) {
              throw new Error(
                `[EntityReplacer] Entity expansion count limit exceeded: ${this._totalExpansions} > ${this._maxTotalExpansions}`
              );
            }
          }
          if (limitLength) {
            const delta = replacement.length - (token.length + 2);
            if (delta > 0) {
              this._expandedLength += delta;
              if (this._expandedLength > this._maxExpandedLength) {
                throw new Error(
                  `[EntityReplacer] Expanded content length limit exceeded: ${this._expandedLength} > ${this._maxExpandedLength}`
                );
              }
            }
          }
        }
      }
      if (last < len) chunks.push(str.slice(last));
      const result = chunks.length === 0 ? str : chunks.join("");
      return this._postCheck(result, original);
    }
    // -------------------------------------------------------------------------
    // Private: limit tier check
    // -------------------------------------------------------------------------
    /**
     * Returns true if a resolved entity of the given tier should count
     * against the expansion/length limits.
     * @param {string} tier  — LIMIT_TIER_EXTERNAL | LIMIT_TIER_BASE
     * @returns {boolean}
     */
    _tierCounts(tier) {
      if (this._limitTiers.has(LIMIT_TIER_ALL)) return true;
      return this._limitTiers.has(tier);
    }
    // -------------------------------------------------------------------------
    // Private: entity resolution
    // -------------------------------------------------------------------------
    /**
     * Resolve a named entity token (without & and ;).
     * Priority: inputMap > externalMap > baseMap
     * Returns the resolved value tagged with its limit tier.
     *
     * @param {string} name
     * @returns {{ value: string, tier: string }|undefined}
     */
    _resolveName(name) {
      if (name in this._inputMap) return { value: this._inputMap[name], tier: LIMIT_TIER_EXTERNAL };
      if (name in this._externalMap) return { value: this._externalMap[name], tier: LIMIT_TIER_EXTERNAL };
      if (name in this._baseMap) return { value: this._baseMap[name], tier: LIMIT_TIER_BASE };
      return void 0;
    }
    /**
     * Classify a codepoint and return the minimum action level that must be applied.
     * Returns -1 when no minimum is imposed (normal allow path).
     *
     * Ranges checked (in priority order):
     *   1. U+0000            — null, governed by nullNCR (always ≥ remove)
     *   2. U+D800–U+DFFF     — surrogates, always prohibited (min: remove)
     *   3. U+0001–U+001F \ {0x09,0x0A,0x0D}  — XML 1.0 restricted C0 (min: remove)
     *      (skipped in XML 1.1 — C0 controls are allowed when written as NCRs)
     *
     * @param {number} cp  — codepoint
     * @returns {number}   — minimum NCR_LEVEL value, or -1 for no restriction
     */
    _classifyNCR(cp) {
      if (cp === 0) return this._ncrNullLevel;
      if (cp >= 55296 && cp <= 57343) return NCR_LEVEL.remove;
      if (this._ncrXmlVersion === 1) {
        if (cp >= 1 && cp <= 31 && !XML10_ALLOWED_C0.has(cp)) return NCR_LEVEL.remove;
      }
      return -1;
    }
    /**
     * Execute a resolved NCR action.
     *
     * @param {number} action   — NCR_LEVEL value
     * @param {string} token    — raw token (e.g. '#38') for error messages
     * @param {number} cp       — codepoint, used only for error messages
     * @returns {string|undefined}
     *   - decoded character string  → 'allow'
     *   - ''                        → 'remove'
     *   - undefined                 → 'leave' (caller must skip past '&' only)
     *   - throws Error              → 'throw'
     */
    _applyNCRAction(action, token, cp) {
      switch (action) {
        case NCR_LEVEL.allow:
          return String.fromCodePoint(cp);
        case NCR_LEVEL.remove:
          return "";
        case NCR_LEVEL.leave:
          return void 0;
        // signal: keep literal
        case NCR_LEVEL.throw:
          throw new Error(
            `[EntityDecoder] Prohibited numeric character reference &${token}; (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`
          );
        default:
          return String.fromCodePoint(cp);
      }
    }
    /**
     * Full NCR resolution pipeline for a numeric token.
     *
     * Steps:
     *   1. Parse the codepoint (decimal or hex).
     *   2. Validate the raw codepoint range (NaN, <0, >0x10FFFF).
     *   3. If numericAllowed is false and no minimum restriction applies → leave as-is.
     *   4. Classify the codepoint to find the minimum required action level.
     *   5. Resolve effective action = max(onNCR, minimum).
     *   6. Apply and return.
     *
     * @param {string} token  — e.g. '#38', '#x26', '#X26'
     * @returns {string|undefined}
     *   - string (incl. '')  — replacement ('' = remove)
     *   - undefined          — leave original &token; as-is
     */
    _resolveNCR(token) {
      const second = token.charCodeAt(1);
      let cp;
      if (second === 120 || second === 88) {
        cp = parseInt(token.slice(2), 16);
      } else {
        cp = parseInt(token.slice(1), 10);
      }
      if (Number.isNaN(cp) || cp < 0 || cp > 1114111) return void 0;
      const minimum = this._classifyNCR(cp);
      if (!this._numericAllowed && minimum < NCR_LEVEL.remove) return void 0;
      const effective = minimum === -1 ? this._ncrOnLevel : Math.max(this._ncrOnLevel, minimum);
      return this._applyNCRAction(effective, token, cp);
    }
  };

  // node_modules/fast-xml-parser/src/xmlparser/OptionsBuilder.js
  var defaultOnDangerousProperty = (name) => {
    if (DANGEROUS_PROPERTY_NAMES.includes(name)) {
      return "__" + name;
    }
    return name;
  };
  var defaultOptions2 = {
    preserveOrder: false,
    attributeNamePrefix: "@_",
    attributesGroupName: false,
    textNodeName: "#text",
    ignoreAttributes: true,
    removeNSPrefix: false,
    // remove NS from tag name or attribute name if true
    allowBooleanAttributes: false,
    //a tag can have attributes without any value
    //ignoreRootElement : false,
    parseTagValue: true,
    parseAttributeValue: false,
    trimValues: true,
    //Trim string values of tag and attributes
    cdataPropName: false,
    numberParseOptions: {
      hex: true,
      leadingZeros: true,
      eNotation: true,
      unicode: false
    },
    tagValueProcessor: function(tagName, val) {
      return val;
    },
    attributeValueProcessor: function(attrName, val) {
      return val;
    },
    stopNodes: [],
    //nested tags will not be parsed even for errors
    alwaysCreateTextNode: false,
    isArray: () => false,
    commentPropName: false,
    unpairedTags: [],
    processEntities: true,
    htmlEntities: false,
    entityDecoder: null,
    ignoreDeclaration: false,
    ignorePiTags: false,
    transformTagName: false,
    transformAttributeName: false,
    updateTag: function(tagName, jPath, attrs) {
      return tagName;
    },
    // skipEmptyListItem: false
    captureMetaData: false,
    maxNestedTags: 100,
    strictReservedNames: true,
    jPath: true,
    // if true, pass jPath string to callbacks; if false, pass matcher instance
    onDangerousProperty: defaultOnDangerousProperty
  };
  function validatePropertyName(propertyName, optionName) {
    if (typeof propertyName !== "string") {
      return;
    }
    const normalized = propertyName.toLowerCase();
    if (DANGEROUS_PROPERTY_NAMES.some((dangerous) => normalized === dangerous.toLowerCase())) {
      throw new Error(
        `[SECURITY] Invalid ${optionName}: "${propertyName}" is a reserved JavaScript keyword that could cause prototype pollution`
      );
    }
    if (criticalProperties.some((dangerous) => normalized === dangerous.toLowerCase())) {
      throw new Error(
        `[SECURITY] Invalid ${optionName}: "${propertyName}" is a reserved JavaScript keyword that could cause prototype pollution`
      );
    }
  }
  function normalizeProcessEntities(value, htmlEntities) {
    if (typeof value === "boolean") {
      return {
        enabled: value,
        // true or false
        maxEntitySize: 1e4,
        maxExpansionDepth: 1e4,
        maxTotalExpansions: Infinity,
        maxExpandedLength: 1e5,
        maxEntityCount: 1e3,
        allowedTags: null,
        tagFilter: null,
        appliesTo: "all"
      };
    }
    if (typeof value === "object" && value !== null) {
      return {
        enabled: value.enabled !== false,
        maxEntitySize: Math.max(1, value.maxEntitySize ?? 1e4),
        maxExpansionDepth: Math.max(1, value.maxExpansionDepth ?? 1e4),
        maxTotalExpansions: Math.max(1, value.maxTotalExpansions ?? Infinity),
        maxExpandedLength: Math.max(1, value.maxExpandedLength ?? 1e5),
        maxEntityCount: Math.max(1, value.maxEntityCount ?? 1e3),
        allowedTags: value.allowedTags ?? null,
        tagFilter: value.tagFilter ?? null,
        appliesTo: value.appliesTo ?? "all"
      };
    }
    return normalizeProcessEntities(true);
  }
  var buildOptions = function(options) {
    const built = Object.assign({}, defaultOptions2, options);
    const propertyNameOptions = [
      { value: built.attributeNamePrefix, name: "attributeNamePrefix" },
      { value: built.attributesGroupName, name: "attributesGroupName" },
      { value: built.textNodeName, name: "textNodeName" },
      { value: built.cdataPropName, name: "cdataPropName" },
      { value: built.commentPropName, name: "commentPropName" }
    ];
    for (const { value, name } of propertyNameOptions) {
      if (value) {
        validatePropertyName(value, name);
      }
    }
    if (built.onDangerousProperty === null) {
      built.onDangerousProperty = defaultOnDangerousProperty;
    }
    built.processEntities = normalizeProcessEntities(built.processEntities, built.htmlEntities);
    built.unpairedTagsSet = new Set(built.unpairedTags);
    if (built.stopNodes && Array.isArray(built.stopNodes)) {
      built.stopNodes = built.stopNodes.map((node) => {
        if (typeof node === "string" && node.startsWith("*.")) {
          return ".." + node.substring(2);
        }
        return node;
      });
    }
    return built;
  };

  // node_modules/fast-xml-parser/src/xmlparser/xmlNode.js
  var METADATA_SYMBOL;
  if (typeof Symbol !== "function") {
    METADATA_SYMBOL = "@@xmlMetadata";
  } else {
    METADATA_SYMBOL = Symbol("XML Node Metadata");
  }
  var XmlNode = class {
    constructor(tagname) {
      this.tagname = tagname;
      this.child = [];
      this[":@"] = /* @__PURE__ */ Object.create(null);
    }
    add(key, val) {
      if (key === "__proto__") key = "#__proto__";
      this.child.push({ [key]: val });
    }
    addChild(node, startIndex) {
      if (node.tagname === "__proto__") node.tagname = "#__proto__";
      if (node[":@"] && Object.keys(node[":@"]).length > 0) {
        this.child.push({ [node.tagname]: node.child, [":@"]: node[":@"] });
      } else {
        this.child.push({ [node.tagname]: node.child });
      }
      this.addStartIndex(startIndex);
    }
    addStartIndex(startIndex) {
      if (startIndex !== void 0) {
        this.child[this.child.length - 1][METADATA_SYMBOL] = { startIndex };
      }
    }
    addEndIndex(endIndex) {
      const lastChild = this.child[this.child.length - 1];
      if (lastChild !== void 0 && lastChild[METADATA_SYMBOL] !== void 0 && lastChild[METADATA_SYMBOL].endIndex === void 0) {
        lastChild[METADATA_SYMBOL].endIndex = endIndex;
      }
    }
    /** symbol used for metadata */
    static getMetaDataSymbol() {
      return METADATA_SYMBOL;
    }
  };

  // node_modules/xml-naming/src/index.js
  var nameStartChar10 = ":A-Za-z_\xC0-\xD6\xD8-\xF6\xF8-\u02FF\u0370-\u037D\u037F-\u0486\u0488-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD";
  var nameChar10 = nameStartChar10 + "\\-\\.\\d\xB7\u0300-\u036F\u203F-\u2040";
  var nameStartChar11 = ":A-Za-z_\xC0-\u02FF\u0370-\u037D\u037F-\u0486\u0488-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}";
  var nameChar11 = nameStartChar11 + "\\-\\.\\d\xB7\u0300-\u036F\u0487\u203F-\u2040";
  var XML_WS = "\\x20\\x09\\x0D\\x0A";
  var buildRegexes = (startChar, char, flags = "") => {
    const ncStart = startChar.replace(":", "");
    const ncChar = char.replace(":", "");
    const ncNamePat = `[${ncStart}][${ncChar}]*`;
    return {
      name: new RegExp(`^[${startChar}][${char}]*$`, flags),
      ncName: new RegExp(`^${ncNamePat}$`, flags),
      qName: new RegExp(`^${ncNamePat}(?::${ncNamePat})?$`, flags),
      nmToken: new RegExp(`^[${char}]+$`, flags),
      nmTokens: new RegExp(`^[${char}]+(?:[${XML_WS}]+[${char}]+)*$`, flags)
    };
  };
  var regexes10 = buildRegexes(nameStartChar10, nameChar10);
  var regexes11 = buildRegexes(nameStartChar11, nameChar11, "u");
  var nameStartCharAscii = ":A-Za-z_";
  var nameCharAscii = nameStartCharAscii + "\\-\\.\\d";
  var regexesAscii = buildRegexes(nameStartCharAscii, nameCharAscii);
  var getRegexes = (xmlVersion = "1.0", asciiOnly = false) => {
    if (asciiOnly) return regexesAscii;
    return xmlVersion === "1.1" ? regexes11 : regexes10;
  };
  var qName = (str, { xmlVersion = "1.0", asciiOnly = false } = {}) => typeof str === "string" && getRegexes(xmlVersion, asciiOnly).qName.test(str);

  // node_modules/fast-xml-parser/src/xmlparser/DocTypeReader.js
  var DocTypeReader = class {
    constructor(options, xmlVersion) {
      this.suppressValidationErr = !options;
      this.options = options;
      this.xmlVersion = xmlVersion || 1;
    }
    setXmlVersion(xmlVersion = 1) {
      this.xmlVersion = xmlVersion;
    }
    readDocType(xmlData, i) {
      const entities = /* @__PURE__ */ Object.create(null);
      let entityCount = 0;
      if (xmlData[i + 3] === "O" && xmlData[i + 4] === "C" && xmlData[i + 5] === "T" && xmlData[i + 6] === "Y" && xmlData[i + 7] === "P" && xmlData[i + 8] === "E") {
        i = i + 9;
        let angleBracketsCount = 1;
        let hasBody = false, comment = false;
        let quoteChar = null;
        let exp = "";
        for (; i < xmlData.length; i++) {
          if (quoteChar !== null) {
            if (xmlData[i] === quoteChar) quoteChar = null;
            exp += xmlData[i];
            continue;
          }
          if (!hasBody && !comment && (xmlData[i] === '"' || xmlData[i] === "'")) {
            quoteChar = xmlData[i];
            exp += xmlData[i];
            continue;
          }
          if (xmlData[i] === "<" && !comment) {
            if (hasBody && hasSeq(xmlData, "!ENTITY", i)) {
              i += 7;
              let entityName, val;
              [entityName, val, i] = this.readEntityExp(xmlData, i + 1, this.suppressValidationErr);
              if (val.indexOf("&") === -1) {
                if (this.options.enabled !== false && this.options.maxEntityCount != null && entityCount >= this.options.maxEntityCount) {
                  throw new Error(
                    `Entity count (${entityCount + 1}) exceeds maximum allowed (${this.options.maxEntityCount})`
                  );
                }
                entities[entityName] = val;
                entityCount++;
              }
            } else if (hasBody && hasSeq(xmlData, "!ELEMENT", i)) {
              i += 8;
              const { index } = this.readElementExp(xmlData, i + 1);
              i = index;
            } else if (hasBody && hasSeq(xmlData, "!ATTLIST", i)) {
              i += 8;
            } else if (hasBody && hasSeq(xmlData, "!NOTATION", i)) {
              i += 9;
              const { index } = this.readNotationExp(xmlData, i + 1, this.suppressValidationErr);
              i = index;
            } else if (hasSeq(xmlData, "!--", i)) comment = true;
            else throw new Error(`Invalid DOCTYPE`);
            angleBracketsCount++;
            exp = "";
          } else if (xmlData[i] === ">") {
            if (comment) {
              if (xmlData[i - 1] === "-" && xmlData[i - 2] === "-") {
                comment = false;
                angleBracketsCount--;
              }
            } else {
              angleBracketsCount--;
            }
            if (angleBracketsCount === 0) {
              break;
            }
          } else if (xmlData[i] === "[") {
            hasBody = true;
          } else {
            exp += xmlData[i];
          }
        }
        if (quoteChar !== null || angleBracketsCount !== 0) {
          throw new Error(`Unclosed DOCTYPE`);
        }
      } else {
        throw new Error(`Invalid Tag instead of DOCTYPE`);
      }
      return { entities, i };
    }
    readEntityExp(xmlData, i) {
      i = skipWhitespace(xmlData, i);
      const startIndex = i;
      while (i < xmlData.length && !/\s/.test(xmlData[i]) && xmlData[i] !== '"' && xmlData[i] !== "'") {
        i++;
      }
      let entityName = xmlData.substring(startIndex, i);
      validateEntityName2(entityName, { xmlVersion: this.xmlVersion });
      i = skipWhitespace(xmlData, i);
      if (!this.suppressValidationErr) {
        if (xmlData.substring(i, i + 6).toUpperCase() === "SYSTEM") {
          throw new Error("External entities are not supported");
        } else if (xmlData[i] === "%") {
          throw new Error("Parameter entities are not supported");
        }
      }
      let entityValue = "";
      [i, entityValue] = this.readIdentifierVal(xmlData, i, "entity");
      if (this.options.enabled !== false && this.options.maxEntitySize != null && entityValue.length > this.options.maxEntitySize) {
        throw new Error(
          `Entity "${entityName}" size (${entityValue.length}) exceeds maximum allowed size (${this.options.maxEntitySize})`
        );
      }
      i--;
      return [entityName, entityValue, i];
    }
    readNotationExp(xmlData, i) {
      i = skipWhitespace(xmlData, i);
      const startIndex = i;
      while (i < xmlData.length && !/\s/.test(xmlData[i])) {
        i++;
      }
      let notationName = xmlData.substring(startIndex, i);
      !this.suppressValidationErr && validateEntityName2(notationName, { xmlVersion: this.xmlVersion });
      i = skipWhitespace(xmlData, i);
      const identifierType = xmlData.substring(i, i + 6).toUpperCase();
      if (!this.suppressValidationErr && identifierType !== "SYSTEM" && identifierType !== "PUBLIC") {
        throw new Error(`Expected SYSTEM or PUBLIC, found "${identifierType}"`);
      }
      i += identifierType.length;
      i = skipWhitespace(xmlData, i);
      let publicIdentifier = null;
      let systemIdentifier = null;
      if (identifierType === "PUBLIC") {
        [i, publicIdentifier] = this.readIdentifierVal(xmlData, i, "publicIdentifier");
        i = skipWhitespace(xmlData, i);
        if (xmlData[i] === '"' || xmlData[i] === "'") {
          [i, systemIdentifier] = this.readIdentifierVal(xmlData, i, "systemIdentifier");
        }
      } else if (identifierType === "SYSTEM") {
        [i, systemIdentifier] = this.readIdentifierVal(xmlData, i, "systemIdentifier");
        if (!this.suppressValidationErr && !systemIdentifier) {
          throw new Error("Missing mandatory system identifier for SYSTEM notation");
        }
      }
      return { notationName, publicIdentifier, systemIdentifier, index: --i };
    }
    readIdentifierVal(xmlData, i, type) {
      let identifierVal = "";
      const startChar = xmlData[i];
      if (startChar !== '"' && startChar !== "'") {
        throw new Error(`Expected quoted string, found "${startChar}"`);
      }
      i++;
      const startIndex = i;
      while (i < xmlData.length && xmlData[i] !== startChar) {
        i++;
      }
      identifierVal = xmlData.substring(startIndex, i);
      if (xmlData[i] !== startChar) {
        throw new Error(`Unterminated ${type} value`);
      }
      i++;
      return [i, identifierVal];
    }
    readElementExp(xmlData, i) {
      i = skipWhitespace(xmlData, i);
      const startIndex = i;
      while (i < xmlData.length && !/\s/.test(xmlData[i])) {
        i++;
      }
      let elementName = xmlData.substring(startIndex, i);
      if (!this.suppressValidationErr && !qName(elementName, { xmlVersion: this.xmlVersion })) {
        throw new Error(`Invalid element name: "${elementName}"`);
      }
      i = skipWhitespace(xmlData, i);
      let contentModel = "";
      if (xmlData[i] === "E" && hasSeq(xmlData, "MPTY", i)) i += 4;
      else if (xmlData[i] === "A" && hasSeq(xmlData, "NY", i)) i += 2;
      else if (xmlData[i] === "(") {
        i++;
        const startIndex2 = i;
        while (i < xmlData.length && xmlData[i] !== ")") {
          i++;
        }
        contentModel = xmlData.substring(startIndex2, i);
        if (xmlData[i] !== ")") {
          throw new Error("Unterminated content model");
        }
      } else if (!this.suppressValidationErr) {
        throw new Error(`Invalid Element Expression, found "${xmlData[i]}"`);
      }
      return {
        elementName,
        contentModel: contentModel.trim(),
        index: i
      };
    }
    readAttlistExp(xmlData, i) {
      i = skipWhitespace(xmlData, i);
      let startIndex = i;
      while (i < xmlData.length && !/\s/.test(xmlData[i])) {
        i++;
      }
      let elementName = xmlData.substring(startIndex, i);
      validateEntityName2(elementName, { xmlVersion: this.xmlVersion });
      i = skipWhitespace(xmlData, i);
      startIndex = i;
      while (i < xmlData.length && !/\s/.test(xmlData[i])) {
        i++;
      }
      let attributeName = xmlData.substring(startIndex, i);
      if (!validateEntityName2(attributeName, { xmlVersion: this.xmlVersion })) {
        throw new Error(`Invalid attribute name: "${attributeName}"`);
      }
      i = skipWhitespace(xmlData, i);
      let attributeType = "";
      if (xmlData.substring(i, i + 8).toUpperCase() === "NOTATION") {
        attributeType = "NOTATION";
        i += 8;
        i = skipWhitespace(xmlData, i);
        if (xmlData[i] !== "(") {
          throw new Error(`Expected '(', found "${xmlData[i]}"`);
        }
        i++;
        let allowedNotations = [];
        while (i < xmlData.length && xmlData[i] !== ")") {
          const startIndex2 = i;
          while (i < xmlData.length && xmlData[i] !== "|" && xmlData[i] !== ")") {
            i++;
          }
          let notation = xmlData.substring(startIndex2, i);
          notation = notation.trim();
          if (!validateEntityName2(notation, { xmlVersion: this.xmlVersion })) {
            throw new Error(`Invalid notation name: "${notation}"`);
          }
          allowedNotations.push(notation);
          if (xmlData[i] === "|") {
            i++;
            i = skipWhitespace(xmlData, i);
          }
        }
        if (xmlData[i] !== ")") {
          throw new Error("Unterminated list of notations");
        }
        i++;
        attributeType += " (" + allowedNotations.join("|") + ")";
      } else {
        const startIndex2 = i;
        while (i < xmlData.length && !/\s/.test(xmlData[i])) {
          i++;
        }
        attributeType += xmlData.substring(startIndex2, i);
        const validTypes = ["CDATA", "ID", "IDREF", "IDREFS", "ENTITY", "ENTITIES", "NMTOKEN", "NMTOKENS"];
        if (!this.suppressValidationErr && !validTypes.includes(attributeType.toUpperCase())) {
          throw new Error(`Invalid attribute type: "${attributeType}"`);
        }
      }
      i = skipWhitespace(xmlData, i);
      let defaultValue = "";
      if (xmlData.substring(i, i + 8).toUpperCase() === "#REQUIRED") {
        defaultValue = "#REQUIRED";
        i += 8;
      } else if (xmlData.substring(i, i + 7).toUpperCase() === "#IMPLIED") {
        defaultValue = "#IMPLIED";
        i += 7;
      } else {
        [i, defaultValue] = this.readIdentifierVal(xmlData, i, "ATTLIST");
      }
      return {
        elementName,
        attributeName,
        attributeType,
        defaultValue,
        index: i
      };
    }
  };
  var skipWhitespace = (data, index) => {
    while (index < data.length && /\s/.test(data[index])) {
      index++;
    }
    return index;
  };
  function hasSeq(data, seq, i) {
    for (let j = 0; j < seq.length; j++) {
      if (seq[j] !== data[i + j + 1]) return false;
    }
    return true;
  }
  function validateEntityName2(name, xmlVersion) {
    if (qName(name, { xmlVersion }))
      return name;
    else
      throw new Error(`Invalid entity name ${name}`);
  }

  // node_modules/anynum/digitTable.js
  var SCRIPT_ZEROS = [
    // Basic Latin (ASCII) — included for completeness / pass-through
    48,
    // 0-9
    // Arabic scripts
    1632,
    // Arabic-Indic ٠١٢٣٤٥٦٧٨٩
    1776,
    // Extended Arabic-Indic (Urdu/Persian/Sindhi) ۰۱۲۳
    // Indic scripts
    2406,
    // Devanagari ०१२३४५६७८९
    2534,
    // Bengali ০১২৩৪৫৬৭৮৯
    2662,
    // Gurmukhi ੦੧੨੩੪੫੬੭੮੯
    2790,
    // Gujarati ૦૧૨૩૪૫૬૭૮૯
    2918,
    // Odia ୦୧୨୩୪୫୬୭୮୯
    3046,
    // Tamil ௦௧௨௩௪௫௬௭௮௯
    3174,
    // Telugu ౦౧౨౩౪౫౬౭౮౯
    3302,
    // Kannada ೦೧೨೩೪೫೬೭೮೯
    3430,
    // Malayalam ൦൧൨൩൪൫൬൭൮൯
    3558,
    // Sinhala Archaic ෦෧෨෩෪෫෬෭෮෯
    // Southeast Asian scripts
    3664,
    // Thai ๐๑๒๓๔๕๖๗๘๙
    3792,
    // Lao ໐໑໒໓໔໕໖໗໘໙
    3872,
    // Tibetan ༠༡༢༣༤༥༦༧༨༩
    4160,
    // Myanmar ၀၁၂၃၄၅၆၇၈၉
    4240,
    // Myanmar Shan ႐႑႒႓႔႕႖႗႘႙
    6112,
    // Khmer ០១២៣៤៥៦៧៨៩
    6160,
    // Mongolian ᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙
    6470,
    // Limbu ᥆᥇᥈᥉᥊᥋᥌᥍᥎᥏
    6608,
    // New Tai Lue ᧐᧑᧒᧓᧔᧕᧖᧗᧘᧙
    6784,
    // Tai Tham Hora ᪀᪁᪂᪃᪄᪅᪆᪇᪈᪉
    6800,
    // Tai Tham Tham ᪐᪑᪒᪓᪔᪕᪖᪗᪘᪙
    6992,
    // Balinese ᭐᭑᭒᭓᭔᭕᭖᭗᭘᭙
    7088,
    // Sundanese ᮰᮱᮲᮳᮴᮵᮶᮷᮸᮹
    7232,
    // Lepcha ᱀᱁᱂᱃᱄᱅᱆᱇᱈᱉
    7248,
    // Ol Chiki ᱐᱑᱒᱓᱔᱕᱖᱗᱘᱙
    // Fullwidth (CJK context)
    65296,
    // Fullwidth ０１２３４５６７８９
    // Mathematical digit variants (Unicode math block)
    120782,
    // Mathematical Bold
    120792,
    // Mathematical Double-Struck
    120802,
    // Mathematical Sans-Serif
    120812,
    // Mathematical Sans-Serif Bold
    120822,
    // Mathematical Monospace
    // Other scripts
    66720,
    // Osmanya 𐒠𐒡𐒢𐒣𐒤𐒥𐒦𐒧𐒨𐒩
    68912,
    // Hanifi Rohingya 𐴰𐴱𐴲𐴳𐴴𐴵𐴶𐴷𐴸𐴹
    69734,
    // Brahmi 𑁦𑁧𑁨𑁩𑁪𑁫𑁬𑁭𑁮𑁯
    69872,
    // Sora Sompeng 𑃰𑃱𑃲𑃳𑃴𑃵𑃶𑃷𑃸𑃹
    69942,
    // Chakma 𑄶𑄷𑄸𑄹𑄺𑄻𑄼𑄽𑄾𑄿
    70096,
    // Sharada 𑇐𑇑𑇒𑇓𑇔𑇕𑇖𑇗𑇘𑇙
    70384,
    // Khudawadi 𑋰𑋱𑋲𑋳𑋴𑋵𑋶𑋷𑋸𑋹
    70736,
    // Newa 𑑐𑑑𑑒𑑓𑑔𑑕𑑖𑑗𑑘𑑙
    70864,
    // Tirhuta 𑓐𑓑𑓒𑓓𑓔𑓕𑓖𑓗𑓘𑓙
    71248,
    // Modi 𑙐𑙑𑙒𑙓𑙔𑙕𑙖𑙗𑙘𑙙
    71360,
    // Takri 𑛀𑛁𑛂𑛃𑛄𑛅𑛆𑛇𑛈𑛉
    71472,
    // Ahom 𑜰𑜱𑜲𑜳𑜴𑜵𑜶𑜷𑜸𑜹
    71904,
    // Warang Citi 𑣠𑣡𑣢𑣣𑣤𑣥𑣦𑣧𑣨𑣩
    72016,
    // Dives Akuru 𑥐𑥑𑥒𑥓𑥔𑥕𑥖𑥗𑥘𑥙
    72688,
    // Khitan Small Script 𑯰𑯱𑯲𑯳𑯴𑯵𑯶𑯷𑯸𑯹
    72784,
    // Bhaiksuki 𑱐𑱑𑱒𑱓𑱔𑱕𑱖𑱗𑱘𑱙
    73040,
    // Masaram Gondi 𑵐𑵑𑵒𑵓𑵔𑵕𑵖𑵗𑵘𑵙
    73120,
    // Gunjala Gondi 𑶠𑶡𑶢𑶣𑶤𑶥𑶦𑶧𑶨𑶩
    73552,
    // Kawi 𑽐𑽑𑽒𑽓𑽔𑽕𑽖𑽗𑽘𑽙
    92768,
    // Mro 𖩠𖩡𖩢𖩣𖩤𖩥𖩦𖩧𖩨𖩩
    92864,
    // Tangsa 𖫀𖫁𖫂𖫃𖫄𖫅𖫆𖫇𖫈𖫉
    93008,
    // Pahawh Hmong 𖭐𖭑𖭒𖭓𖭔𖭕𖭖𖭗𖭘𖭙
    123200,
    // Nyiakeng Puachue Hmong 𞅀𞅁𞅂𞅃𞅄𞅅𞅆𞅇𞅈𞅉
    123632,
    // Wancho 𞋰𞋱𞋲𞋳𞋴𞋵𞋶𞋷𞋸𞋹
    124144,
    // Nag Mundari 𞓰𞓱𞓲𞓳𞓴𞓵𞓶𞓷𞓸𞓹
    125264,
    // Adlam 𞥐𞥑𞥒𞥓𞥔𞥕𞥖𞥗𞥘𞥙
    130032
    // Segmented digit symbols 🯰🯱🯲🯳🯴🯵🯶🯷🯸🯹
  ];
  var NOT_DIGIT = 255;
  var HIGH_MAP = /* @__PURE__ */ new Map();
  var LOW_MAX = 65535;
  var LOW_MIN = 1632;
  var TABLE_OFFSET = LOW_MIN;
  var TABLE_SIZE = LOW_MAX - LOW_MIN + 1;
  var TABLE = new Uint8Array(TABLE_SIZE).fill(NOT_DIGIT);
  for (const zero of SCRIPT_ZEROS) {
    for (let d = 0; d < 10; d++) {
      const cp = zero + d;
      if (cp <= LOW_MAX) {
        TABLE[cp - TABLE_OFFSET] = d;
      } else {
        HIGH_MAP.set(cp, d);
      }
    }
  }

  // node_modules/anynum/anynum.js
  var CHAR_0 = 48;
  var CHAR_9 = 57;
  var CHAR_MINUS = 45;
  var MINUS_SET = /* @__PURE__ */ new Set([8722, 65293, 65123]);
  function anynum(str) {
    if (typeof str !== "string") return str;
    const len = str.length;
    if (len === 0) return str;
    let firstHit = -1;
    for (let i = 0; i < len; i++) {
      const cc = str.charCodeAt(i);
      if (cc >= CHAR_0 && cc <= CHAR_9 || cc === CHAR_MINUS) continue;
      if (cc < TABLE_OFFSET) {
        if (MINUS_SET.has(cc)) {
          firstHit = i;
          break;
        }
        continue;
      }
      if (cc >= 55296 && cc <= 56319) {
        if (i + 1 < len) {
          const low = str.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343) {
            const cp = 65536 + (cc - 55296 << 10) + (low - 56320);
            if (HIGH_MAP.has(cp)) {
              firstHit = i;
              break;
            }
          }
        }
        continue;
      }
      if (TABLE[cc - TABLE_OFFSET] !== NOT_DIGIT || MINUS_SET.has(cc)) {
        firstHit = i;
        break;
      }
    }
    if (firstHit === -1) return str;
    const chars = [];
    if (firstHit > 0) chars.push(str.slice(0, firstHit));
    for (let i = firstHit; i < len; i++) {
      const cc = str.charCodeAt(i);
      if (cc >= CHAR_0 && cc <= CHAR_9 || cc === CHAR_MINUS) {
        chars.push(str[i]);
        continue;
      }
      if (cc < TABLE_OFFSET) {
        chars.push(MINUS_SET.has(cc) ? "-" : str[i]);
        continue;
      }
      if (cc >= 55296 && cc <= 56319) {
        if (i + 1 < len) {
          const low = str.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343) {
            const cp = 65536 + (cc - 55296 << 10) + (low - 56320);
            const d2 = HIGH_MAP.get(cp);
            if (d2 !== void 0) {
              chars.push(String.fromCharCode(d2 + 48));
              i++;
              continue;
            }
          }
        }
        chars.push(str[i]);
        continue;
      }
      if (MINUS_SET.has(cc)) {
        chars.push("-");
        continue;
      }
      const d = TABLE[cc - TABLE_OFFSET];
      chars.push(d !== NOT_DIGIT ? String.fromCharCode(d + 48) : str[i]);
    }
    return chars.join("");
  }
  var anynum_default = anynum;

  // node_modules/strnum/strnum.js
  var hexRegex = /^[-+]?0x[a-fA-F0-9]+$/;
  var binRegex = /^0b[01]+$/;
  var octRegex = /^0o[0-7]+$/;
  var numRegex = /^([\-\+])?(0*)([0-9]*(\.[0-9]*)?)$/;
  var consider = {
    hex: true,
    binary: false,
    octal: false,
    leadingZeros: true,
    decimalPoint: ".",
    eNotation: true,
    //skipLike: /regex/,
    infinity: "original",
    // "null", "infinity" (Infinity type), "string" ("Infinity" (the string literal))
    unicode: false
  };
  function toNumber(str, options = {}) {
    options = Object.assign({}, consider, options);
    if (!str || typeof str !== "string") return str;
    let trimmedStr = str.trim();
    if (trimmedStr.length === 0) return str;
    else if (options.skipLike !== void 0 && options.skipLike.test(trimmedStr)) return str;
    else if (trimmedStr === "0") return 0;
    if (options.unicode) {
      trimmedStr = anynum_default(trimmedStr);
      if (trimmedStr === "0") return 0;
    }
    if (options.hex && hexRegex.test(trimmedStr)) {
      return parse_int(trimmedStr, 16);
    } else if (options.binary && binRegex.test(trimmedStr)) {
      return parse_int(trimmedStr, 2);
    } else if (options.octal && octRegex.test(trimmedStr)) {
      return parse_int(trimmedStr, 8);
    } else if (!isFinite(trimmedStr)) {
      const num = Number(trimmedStr);
      if (Number.isNaN(num)) return str;
      return handleInfinity(str, num, options);
    } else if (trimmedStr.includes("e") || trimmedStr.includes("E")) {
      return resolveEnotation(str, trimmedStr, options);
    } else {
      const match = numRegex.exec(trimmedStr);
      if (match) {
        const sign = match[1] || "";
        const leadingZeros = match[2];
        let numTrimmedByZeros = trimZeros(match[3]);
        const decimalAdjacentToLeadingZeros = sign ? (
          // 0., -00., 000.
          trimmedStr[leadingZeros.length + 1] === "."
        ) : trimmedStr[leadingZeros.length] === ".";
        if (!options.leadingZeros && (leadingZeros.length > 1 || leadingZeros.length === 1 && !decimalAdjacentToLeadingZeros)) {
          return str;
        } else {
          const num = Number(trimmedStr);
          const parsedStr = String(num);
          if (num === 0) return num;
          if (parsedStr.search(/[eE]/) !== -1) {
            if (options.eNotation) return num;
            else return str;
          } else if (trimmedStr.indexOf(".") !== -1) {
            if (parsedStr === "0") return num;
            else if (parsedStr === numTrimmedByZeros) return num;
            else if (parsedStr === `${sign}${numTrimmedByZeros}`) return num;
            else return str;
          }
          let n = leadingZeros ? numTrimmedByZeros : trimmedStr;
          if (leadingZeros) {
            return n === parsedStr || sign + n === parsedStr ? num : str;
          } else {
            return n === parsedStr || n === sign + parsedStr ? num : str;
          }
        }
      } else {
        return str;
      }
    }
  }
  var eNotationRegx = /^([-+])?(0*)(\d*(\.\d*)?[eE][-\+]?\d+)$/;
  function resolveEnotation(str, trimmedStr, options) {
    if (!options.eNotation) return str;
    const notation = trimmedStr.match(eNotationRegx);
    if (notation) {
      let sign = notation[1] || "";
      const eChar = notation[3].indexOf("e") === -1 ? "E" : "e";
      const leadingZeros = notation[2];
      const eAdjacentToLeadingZeros = sign ? (
        // 0E.
        trimmedStr[leadingZeros.length + 1] === eChar
      ) : trimmedStr[leadingZeros.length] === eChar;
      if (leadingZeros.length > 1 && eAdjacentToLeadingZeros) return str;
      else if (leadingZeros.length === 1 && (notation[3].startsWith(`.${eChar}`) || notation[3][0] === eChar)) {
        return Number(trimmedStr);
      } else if (leadingZeros.length > 0) {
        if (options.leadingZeros && !eAdjacentToLeadingZeros) {
          return Number(trimmedStr);
        } else return str;
      } else {
        return Number(trimmedStr);
      }
    } else {
      return str;
    }
  }
  function trimZeros(numStr) {
    if (numStr && numStr.indexOf(".") !== -1) {
      let end = numStr.length;
      while (end > 0 && numStr.charCodeAt(end - 1) === 48) end--;
      numStr = numStr.slice(0, end);
      if (numStr === ".") numStr = "0";
      else if (numStr[0] === ".") numStr = "0" + numStr;
      else if (numStr[numStr.length - 1] === ".") numStr = numStr.substring(0, numStr.length - 1);
      return numStr;
    }
    return numStr;
  }
  function parse_int(numStr, base) {
    const str = numStr.trim();
    if (base === 2 || base === 8) numStr = str.substring(2);
    if (parseInt) return parseInt(numStr, base);
    else if (Number.parseInt) return Number.parseInt(numStr, base);
    else if (window && window.parseInt) return window.parseInt(numStr, base);
    else throw new Error("parseInt, Number.parseInt, window.parseInt are not supported");
  }
  function handleInfinity(str, num, options) {
    const isPositive = num === Infinity;
    switch (options.infinity.toLowerCase()) {
      case "null":
        return null;
      case "infinity":
        return num;
      // Return Infinity or -Infinity
      case "string":
        return isPositive ? "Infinity" : "-Infinity";
      case "original":
      default:
        return str;
    }
  }

  // node_modules/fast-xml-parser/src/ignoreAttributes.js
  function getIgnoreAttributesFn(ignoreAttributes) {
    if (typeof ignoreAttributes === "function") {
      return ignoreAttributes;
    }
    if (Array.isArray(ignoreAttributes)) {
      return (attrName) => {
        for (const pattern of ignoreAttributes) {
          if (typeof pattern === "string" && attrName === pattern) {
            return true;
          }
          if (pattern instanceof RegExp && pattern.test(attrName)) {
            return true;
          }
        }
      };
    }
    return () => false;
  }

  // node_modules/path-expression-matcher/src/Expression.js
  var Expression = class {
    /**
     * Create a new Expression
     * @param {string} pattern - Pattern string (e.g., "root.users.user", "..user[id]")
     * @param {Object} options - Configuration options
     * @param {string} options.separator - Path separator (default: '.')
     */
    constructor(pattern, options = {}, data) {
      this.pattern = pattern;
      this.separator = options.separator || ".";
      this.segments = this._parse(pattern);
      this.data = data;
      this._hasDeepWildcard = this.segments.some((seg) => seg.type === "deep-wildcard");
      this._hasAttributeCondition = this.segments.some((seg) => seg.attrName !== void 0);
      this._hasPositionSelector = this.segments.some((seg) => seg.position !== void 0);
    }
    /**
     * Parse pattern string into segments
     * @private
     * @param {string} pattern - Pattern to parse
     * @returns {Array} Array of segment objects
     */
    _parse(pattern) {
      const segments = [];
      let i = 0;
      let currentPart = "";
      while (i < pattern.length) {
        if (pattern[i] === this.separator) {
          if (i + 1 < pattern.length && pattern[i + 1] === this.separator) {
            if (currentPart.trim()) {
              segments.push(this._parseSegment(currentPart.trim()));
              currentPart = "";
            }
            segments.push({ type: "deep-wildcard" });
            i += 2;
          } else {
            if (currentPart.trim()) {
              segments.push(this._parseSegment(currentPart.trim()));
            }
            currentPart = "";
            i++;
          }
        } else {
          currentPart += pattern[i];
          i++;
        }
      }
      if (currentPart.trim()) {
        segments.push(this._parseSegment(currentPart.trim()));
      }
      return segments;
    }
    /**
     * Parse a single segment
     * @private
     * @param {string} part - Segment string (e.g., "user", "ns::user", "user[id]", "ns::user:first")
     * @returns {Object} Segment object
     */
    _parseSegment(part) {
      const segment = { type: "tag" };
      let bracketContent = null;
      let withoutBrackets = part;
      const bracketMatch = part.match(/^([^\[]+)(\[[^\]]*\])(.*)$/);
      if (bracketMatch) {
        withoutBrackets = bracketMatch[1] + bracketMatch[3];
        if (bracketMatch[2]) {
          const content = bracketMatch[2].slice(1, -1);
          if (content) {
            bracketContent = content;
          }
        }
      }
      let namespace = void 0;
      let tagAndPosition = withoutBrackets;
      if (withoutBrackets.includes("::")) {
        const nsIndex = withoutBrackets.indexOf("::");
        namespace = withoutBrackets.substring(0, nsIndex).trim();
        tagAndPosition = withoutBrackets.substring(nsIndex + 2).trim();
        if (!namespace) {
          throw new Error(`Invalid namespace in pattern: ${part}`);
        }
      }
      let tag = void 0;
      let positionMatch = null;
      if (tagAndPosition.includes(":")) {
        const colonIndex = tagAndPosition.lastIndexOf(":");
        const tagPart = tagAndPosition.substring(0, colonIndex).trim();
        const posPart = tagAndPosition.substring(colonIndex + 1).trim();
        const isPositionKeyword = ["first", "last", "odd", "even"].includes(posPart) || /^nth\(\d+\)$/.test(posPart);
        if (isPositionKeyword) {
          tag = tagPart;
          positionMatch = posPart;
        } else {
          tag = tagAndPosition;
        }
      } else {
        tag = tagAndPosition;
      }
      if (!tag) {
        throw new Error(`Invalid segment pattern: ${part}`);
      }
      segment.tag = tag;
      if (namespace) {
        segment.namespace = namespace;
      }
      if (bracketContent) {
        if (bracketContent.includes("=")) {
          const eqIndex = bracketContent.indexOf("=");
          segment.attrName = bracketContent.substring(0, eqIndex).trim();
          segment.attrValue = bracketContent.substring(eqIndex + 1).trim();
        } else {
          segment.attrName = bracketContent.trim();
        }
      }
      if (positionMatch) {
        const nthMatch = positionMatch.match(/^nth\((\d+)\)$/);
        if (nthMatch) {
          segment.position = "nth";
          segment.positionValue = parseInt(nthMatch[1], 10);
        } else {
          segment.position = positionMatch;
        }
      }
      return segment;
    }
    /**
     * Get the number of segments
     * @returns {number}
     */
    get length() {
      return this.segments.length;
    }
    /**
     * Check if expression contains deep wildcard
     * @returns {boolean}
     */
    hasDeepWildcard() {
      return this._hasDeepWildcard;
    }
    /**
     * Check if expression has attribute conditions
     * @returns {boolean}
     */
    hasAttributeCondition() {
      return this._hasAttributeCondition;
    }
    /**
     * Check if expression has position selectors
     * @returns {boolean}
     */
    hasPositionSelector() {
      return this._hasPositionSelector;
    }
    /**
     * Get string representation
     * @returns {string}
     */
    toString() {
      return this.pattern;
    }
  };

  // node_modules/path-expression-matcher/src/ExpressionSet.js
  var ExpressionSet = class {
    constructor() {
      this._byDepthAndTag = /* @__PURE__ */ new Map();
      this._wildcardByDepth = /* @__PURE__ */ new Map();
      this._deepWildcards = [];
      this._deepByTerminalTag = /* @__PURE__ */ new Map();
      this._patterns = /* @__PURE__ */ new Set();
      this._sealed = false;
    }
    /**
     * Add an Expression to the set.
     * Duplicate patterns (same pattern string) are silently ignored.
     *
     * @param {import('./Expression.js').default} expression - A pre-constructed Expression instance
     * @returns {this} for chaining
     * @throws {TypeError} if called after seal()
     *
     * @example
     * set.add(new Expression('root.users.user'));
     * set.add(new Expression('..script'));
     */
    add(expression) {
      if (this._sealed) {
        throw new TypeError(
          "ExpressionSet is sealed. Create a new ExpressionSet to add more expressions."
        );
      }
      if (this._patterns.has(expression.pattern)) return this;
      this._patterns.add(expression.pattern);
      if (expression.hasDeepWildcard()) {
        const lastSeg2 = expression.segments[expression.segments.length - 1];
        if (lastSeg2 && lastSeg2.type !== "deep-wildcard" && lastSeg2.tag !== "*") {
          const tag2 = lastSeg2.tag;
          if (!this._deepByTerminalTag.has(tag2)) this._deepByTerminalTag.set(tag2, []);
          this._deepByTerminalTag.get(tag2).push(expression);
        } else {
          this._deepWildcards.push(expression);
        }
        return this;
      }
      const depth = expression.length;
      const lastSeg = expression.segments[expression.segments.length - 1];
      const tag = lastSeg?.tag;
      if (!tag || tag === "*") {
        if (!this._wildcardByDepth.has(depth)) this._wildcardByDepth.set(depth, []);
        this._wildcardByDepth.get(depth).push(expression);
      } else {
        const key = `${depth}:${tag}`;
        if (!this._byDepthAndTag.has(key)) this._byDepthAndTag.set(key, []);
        this._byDepthAndTag.get(key).push(expression);
      }
      return this;
    }
    /**
     * Add multiple expressions at once.
     *
     * @param {import('./Expression.js').default[]} expressions - Array of Expression instances
     * @returns {this} for chaining
     *
     * @example
     * set.addAll([
     *   new Expression('root.users.user'),
     *   new Expression('root.config.setting'),
     * ]);
     */
    addAll(expressions) {
      for (const expr of expressions) this.add(expr);
      return this;
    }
    /**
     * Check whether a pattern string is already present in the set.
     *
     * @param {import('./Expression.js').default} expression
     * @returns {boolean}
     */
    has(expression) {
      return this._patterns.has(expression.pattern);
    }
    /**
     * Number of expressions in the set.
     * @type {number}
     */
    get size() {
      return this._patterns.size;
    }
    /**
     * Seal the set against further modifications.
     * Useful to prevent accidental mutations after config is built.
     * Calling add() or addAll() on a sealed set throws a TypeError.
     *
     * @returns {this}
     */
    seal() {
      this._sealed = true;
      return this;
    }
    /**
     * Whether the set has been sealed.
     * @type {boolean}
     */
    get isSealed() {
      return this._sealed;
    }
    /**
     * Test whether the matcher's current path matches any expression in the set.
     *
     * Evaluation order (cheapest → most expensive):
     *  1. Exact depth + tag bucket  — O(1) lookup, typically 0–2 expressions
     *  2. Depth-only wildcard bucket — O(1) lookup, rare
     *  3. Deep-wildcard list         — always checked, but usually small
     *
     * @param {import('./Matcher.js').default} matcher - Matcher instance (or readOnly view)
     * @returns {boolean} true if any expression matches the current path
     *
     * @example
     * if (stopNodes.matchesAny(matcher)) {
     *   // handle stop node
     * }
     */
    matchesAny(matcher) {
      return this.findMatch(matcher) !== null;
    }
    /**
    * Find and return the first Expression that matches the matcher's current path.
    *
    * Uses the same evaluation order as matchesAny (cheapest → most expensive):
    *  1. Exact depth + tag bucket
    *  2. Depth-only wildcard bucket
    *  3. Deep-wildcard list
    *
    * @param {import('./Matcher.js').default} matcher - Matcher instance (or readOnly view)
    * @returns {import('./Expression.js').default | null} the first matching Expression, or null
    *
    * @example
    * const expr = stopNodes.findMatch(matcher);
    * if (expr) {
    *   // access expr.config, expr.pattern, etc.
    * }
    */
    findMatch(matcher) {
      const depth = matcher.getDepth();
      const tag = matcher.getCurrentTag();
      const exactKey = `${depth}:${tag}`;
      const exactBucket = this._byDepthAndTag.get(exactKey);
      if (exactBucket) {
        for (let i = 0; i < exactBucket.length; i++) {
          if (matcher.matches(exactBucket[i])) return exactBucket[i];
        }
      }
      const wildcardBucket = this._wildcardByDepth.get(depth);
      if (wildcardBucket) {
        for (let i = 0; i < wildcardBucket.length; i++) {
          if (matcher.matches(wildcardBucket[i])) return wildcardBucket[i];
        }
      }
      const deepBucket = this._deepByTerminalTag.get(tag);
      if (deepBucket) {
        for (let i = 0; i < deepBucket.length; i++) {
          if (matcher.matches(deepBucket[i])) return deepBucket[i];
        }
      }
      for (let i = 0; i < this._deepWildcards.length; i++) {
        if (matcher.matches(this._deepWildcards[i])) return this._deepWildcards[i];
      }
      return null;
    }
  };

  // node_modules/path-expression-matcher/src/Matcher.js
  var MatcherView = class {
    /**
     * @param {Matcher} matcher - The parent Matcher instance to read from.
     */
    constructor(matcher) {
      this._matcher = matcher;
    }
    /**
     * Get the path separator used by the parent matcher.
     * @returns {string}
     */
    get separator() {
      return this._matcher.separator;
    }
    /**
     * Get current tag name.
     * @returns {string|undefined}
     */
    getCurrentTag() {
      const path = this._matcher.path;
      return path.length > 0 ? path[path.length - 1].tag : void 0;
    }
    /**
     * Get current namespace.
     * @returns {string|undefined}
     */
    getCurrentNamespace() {
      const path = this._matcher.path;
      return path.length > 0 ? path[path.length - 1].namespace : void 0;
    }
    /**
     * Get current node's attribute value.
     * @param {string} attrName
     * @returns {*}
     */
    getAttrValue(attrName) {
      const path = this._matcher.path;
      if (path.length === 0) return void 0;
      return path[path.length - 1].values?.[attrName];
    }
    /**
     * Check if current node has an attribute.
     * @param {string} attrName
     * @returns {boolean}
     */
    hasAttr(attrName) {
      const path = this._matcher.path;
      if (path.length === 0) return false;
      const current = path[path.length - 1];
      return current.values !== void 0 && attrName in current.values;
    }
    /**
     * Get the value of a "kept" attribute from the nearest ancestor (or
     * current node) that declared it via `push(tag, attrs, ns, { keep: [...] })`.
     * @param {string} attrName
     * @returns {*}
     */
    getAnyParentAttr(attrName) {
      return this._matcher.getAnyParentAttr(attrName);
    }
    /**
     * Check whether any ancestor (or the current node) kept the given
     * attribute via `push(tag, attrs, ns, { keep: [...] })`.
     * @param {string} attrName
     * @returns {boolean}
     */
    hasAnyParentAttr(attrName) {
      return this._matcher.hasAnyParentAttr(attrName);
    }
    /**
     * Get current node's sibling position (child index in parent).
     * @returns {number}
     */
    getPosition() {
      const path = this._matcher.path;
      if (path.length === 0) return -1;
      return path[path.length - 1].position ?? 0;
    }
    /**
     * Get current node's repeat counter (occurrence count of this tag name).
     * @returns {number}
     */
    getCounter() {
      const path = this._matcher.path;
      if (path.length === 0) return -1;
      return path[path.length - 1].counter ?? 0;
    }
    /**
     * Get current node's sibling index (alias for getPosition).
     * @returns {number}
     * @deprecated Use getPosition() or getCounter() instead
     */
    getIndex() {
      return this.getPosition();
    }
    /**
     * Get current path depth.
     * @returns {number}
     */
    getDepth() {
      return this._matcher.path.length;
    }
    /**
     * Get path as string.
     * @param {string} [separator] - Optional separator (uses default if not provided)
     * @param {boolean} [includeNamespace=true]
     * @returns {string}
     */
    toString(separator, includeNamespace = true) {
      return this._matcher.toString(separator, includeNamespace);
    }
    /**
     * Get path as array of tag names.
     * @returns {string[]}
     */
    toArray() {
      return this._matcher.path.map((n) => n.tag);
    }
    /**
     * Match current path against an Expression.
     * @param {Expression} expression
     * @returns {boolean}
     */
    matches(expression) {
      return this._matcher.matches(expression);
    }
    /**
     * Match any expression in the given set against the current path.
     * @param {ExpressionSet} exprSet
     * @returns {boolean}
     */
    matchesAny(exprSet) {
      return exprSet.matchesAny(this._matcher);
    }
  };
  var Matcher = class {
    /**
     * Create a new Matcher.
     * @param {Object} [options={}]
     * @param {string} [options.separator='.'] - Default path separator
     */
    constructor(options = {}) {
      this.separator = options.separator || ".";
      this.path = [];
      this.siblingStacks = [];
      this._pathStringCache = null;
      this._view = new MatcherView(this);
      this._keptAttrs = [];
    }
    /**
     * Push a new tag onto the path.
     * @param {string} tagName
     * @param {Object|null} [attrValues=null]
     * @param {string|null} [namespace=null]
     * @param {Object|null} [options=null]
     * @param {string[]} [options.keep] - Names of attributes (from attrValues)
     */
    push(tagName, attrValues = null, namespace = null, options = null) {
      this._pathStringCache = null;
      if (this.path.length > 0) {
        this.path[this.path.length - 1].values = void 0;
      }
      const currentLevel = this.path.length;
      let level = this.siblingStacks[currentLevel];
      if (!level) {
        level = { counts: /* @__PURE__ */ new Map(), total: 0 };
        this.siblingStacks[currentLevel] = level;
      }
      const siblingKey = namespace ? `${namespace}:${tagName}` : tagName;
      const counter = level.counts.get(siblingKey) || 0;
      const position = level.total;
      level.counts.set(siblingKey, counter + 1);
      level.total++;
      const node = {
        tag: tagName,
        position,
        counter
      };
      if (namespace !== null && namespace !== void 0) {
        node.namespace = namespace;
      }
      if (attrValues !== null && attrValues !== void 0) {
        node.values = attrValues;
      }
      this.path.push(node);
      const depth = this.path.length;
      const keep = options !== null ? options.keep : null;
      if (keep !== null && keep !== void 0 && keep.length > 0 && attrValues) {
        for (let i = 0; i < keep.length; i++) {
          const name = keep[i];
          if (attrValues[name] !== void 0) {
            this._keptAttrs.push({ depth, name, value: attrValues[name] });
          }
        }
      }
    }
    /**
     * Pop the last tag from the path.
     * @returns {Object|undefined} The popped node
     */
    pop() {
      if (this.path.length === 0) return void 0;
      this._pathStringCache = null;
      const node = this.path.pop();
      if (this.siblingStacks.length > this.path.length + 1) {
        this.siblingStacks.length = this.path.length + 1;
      }
      const poppedDepth = this.path.length + 1;
      while (this._keptAttrs.length > 0 && this._keptAttrs[this._keptAttrs.length - 1].depth >= poppedDepth) {
        this._keptAttrs.pop();
      }
      return node;
    }
    /**
     * Update current node's attribute values.
     * Useful when attributes are parsed after push.
     * @param {Object} attrValues
     */
    updateCurrent(attrValues) {
      if (this.path.length > 0) {
        const current = this.path[this.path.length - 1];
        if (attrValues !== null && attrValues !== void 0) {
          current.values = attrValues;
        }
      }
    }
    /**
     * Get current tag name.
     * @returns {string|undefined}
     */
    getCurrentTag() {
      return this.path.length > 0 ? this.path[this.path.length - 1].tag : void 0;
    }
    /**
     * Get current namespace.
     * @returns {string|undefined}
     */
    getCurrentNamespace() {
      return this.path.length > 0 ? this.path[this.path.length - 1].namespace : void 0;
    }
    /**
     * Get current node's attribute value.
     * @param {string} attrName
     * @returns {*}
     */
    getAttrValue(attrName) {
      if (this.path.length === 0) return void 0;
      return this.path[this.path.length - 1].values?.[attrName];
    }
    /**
     * Check if current node has an attribute.
     * @param {string} attrName
     * @returns {boolean}
     */
    hasAttr(attrName) {
      if (this.path.length === 0) return false;
      const current = this.path[this.path.length - 1];
      return current.values !== void 0 && attrName in current.values;
    }
    /**
     * Get the value of a "kept" attribute from the nearest ancestor (or
     * current node) that declared it via `push(tag, attrs, ns, { keep: [...] })`.
     * Unlike getAttrValue(), this works regardless of how deep the path has
     * gone since the attribute was pushed — but only for attribute names that
     * were explicitly marked with `keep` at push time. Cost is proportional to
     * the number of currently-kept attributes (typically 0-3), not path depth.
     * @param {string} attrName
     * @returns {*} the value, or undefined if no ancestor kept this attribute
     */
    getAnyParentAttr(attrName) {
      const kept = this._keptAttrs;
      for (let i = kept.length - 1; i >= 0; i--) {
        if (kept[i].name === attrName) return kept[i].value;
      }
      return void 0;
    }
    /**
     * Check whether any ancestor (or the current node) kept the given
     * attribute via `push(tag, attrs, ns, { keep: [...] })`.
     * @param {string} attrName
     * @returns {boolean}
     */
    hasAnyParentAttr(attrName) {
      const kept = this._keptAttrs;
      for (let i = kept.length - 1; i >= 0; i--) {
        if (kept[i].name === attrName) return true;
      }
      return false;
    }
    /**
     * Get current node's sibling position (child index in parent).
     * @returns {number}
     */
    getPosition() {
      if (this.path.length === 0) return -1;
      return this.path[this.path.length - 1].position ?? 0;
    }
    /**
     * Get current node's repeat counter (occurrence count of this tag name).
     * @returns {number}
     */
    getCounter() {
      if (this.path.length === 0) return -1;
      return this.path[this.path.length - 1].counter ?? 0;
    }
    /**
     * Get current node's sibling index (alias for getPosition).
     * @returns {number}
     * @deprecated Use getPosition() or getCounter() instead
     */
    getIndex() {
      return this.getPosition();
    }
    /**
     * Get current path depth.
     * @returns {number}
     */
    getDepth() {
      return this.path.length;
    }
    /**
     * Get path as string.
     * @param {string} [separator] - Optional separator (uses default if not provided)
     * @param {boolean} [includeNamespace=true]
     * @returns {string}
     */
    toString(separator, includeNamespace = true) {
      const sep2 = separator || this.separator;
      const isDefault = sep2 === this.separator && includeNamespace === true;
      if (isDefault) {
        if (this._pathStringCache !== null) {
          return this._pathStringCache;
        }
        const result = this.path.map(
          (n) => n.namespace ? `${n.namespace}:${n.tag}` : n.tag
        ).join(sep2);
        this._pathStringCache = result;
        return result;
      }
      return this.path.map(
        (n) => includeNamespace && n.namespace ? `${n.namespace}:${n.tag}` : n.tag
      ).join(sep2);
    }
    /**
     * Get path as array of tag names.
     * @returns {string[]}
     */
    toArray() {
      return this.path.map((n) => n.tag);
    }
    /**
     * Reset the path to empty.
     */
    reset() {
      this._pathStringCache = null;
      this.path = [];
      this.siblingStacks = [];
      this._keptAttrs = [];
    }
    /**
     * Match current path against an Expression.
     * @param {Expression} expression
     * @returns {boolean}
     */
    matches(expression) {
      const segments = expression.segments;
      if (segments.length === 0) {
        return false;
      }
      if (expression.hasDeepWildcard()) {
        return this._matchWithDeepWildcard(segments);
      }
      return this._matchSimple(segments);
    }
    /**
     * @private
     */
    _matchSimple(segments) {
      if (this.path.length !== segments.length) {
        return false;
      }
      for (let i = 0; i < segments.length; i++) {
        if (!this._matchSegment(segments[i], this.path[i], i === this.path.length - 1)) {
          return false;
        }
      }
      return true;
    }
    /**
     * @private
     */
    _matchWithDeepWildcard(segments) {
      let pathIdx = this.path.length - 1;
      let segIdx = segments.length - 1;
      while (segIdx >= 0 && pathIdx >= 0) {
        const segment = segments[segIdx];
        if (segment.type === "deep-wildcard") {
          segIdx--;
          if (segIdx < 0) {
            return true;
          }
          const nextSeg = segments[segIdx];
          let found = false;
          for (let i = pathIdx; i >= 0; i--) {
            if (this._matchSegment(nextSeg, this.path[i], i === this.path.length - 1)) {
              pathIdx = i - 1;
              segIdx--;
              found = true;
              break;
            }
          }
          if (!found) {
            return false;
          }
        } else {
          if (!this._matchSegment(segment, this.path[pathIdx], pathIdx === this.path.length - 1)) {
            return false;
          }
          pathIdx--;
          segIdx--;
        }
      }
      return segIdx < 0;
    }
    /**
     * @private
     */
    _matchSegment(segment, node, isCurrentNode) {
      if (segment.tag !== "*" && segment.tag !== node.tag) {
        return false;
      }
      if (segment.namespace !== void 0) {
        if (segment.namespace !== "*" && segment.namespace !== node.namespace) {
          return false;
        }
      }
      if (segment.attrName !== void 0) {
        if (!isCurrentNode) {
          return false;
        }
        if (!node.values || !(segment.attrName in node.values)) {
          return false;
        }
        if (segment.attrValue !== void 0) {
          if (String(node.values[segment.attrName]) !== String(segment.attrValue)) {
            return false;
          }
        }
      }
      if (segment.position !== void 0) {
        if (!isCurrentNode) {
          return false;
        }
        const counter = node.counter ?? 0;
        if (segment.position === "first" && counter !== 0) {
          return false;
        } else if (segment.position === "odd" && counter % 2 !== 1) {
          return false;
        } else if (segment.position === "even" && counter % 2 !== 0) {
          return false;
        } else if (segment.position === "nth" && counter !== segment.positionValue) {
          return false;
        }
      }
      return true;
    }
    /**
     * Match any expression in the given set against the current path.
     * @param {ExpressionSet} exprSet
     * @returns {boolean}
     */
    matchesAny(exprSet) {
      return exprSet.matchesAny(this);
    }
    /**
     * Create a snapshot of current state.
     * @returns {Object}
     */
    snapshot() {
      return {
        path: this.path.map((node) => ({ ...node })),
        siblingStacks: this.siblingStacks.map((level) => level ? { counts: new Map(level.counts), total: level.total } : level),
        keptAttrs: this._keptAttrs.map((entry) => ({ ...entry }))
      };
    }
    /**
     * Restore state from snapshot.
     * @param {Object} snapshot
     */
    restore(snapshot) {
      this._pathStringCache = null;
      this.path = snapshot.path.map((node) => ({ ...node }));
      this.siblingStacks = snapshot.siblingStacks.map((level) => level ? { counts: new Map(level.counts), total: level.total } : level);
      this._keptAttrs = (snapshot.keptAttrs || []).map((entry) => ({ ...entry }));
    }
    /**
     * Return the read-only {@link MatcherView} for this matcher.
     *
     * The same instance is returned on every call — no allocation occurs.
     * It always reflects the current parser state and is safe to pass to
     * user callbacks without risk of accidental mutation.
     *
     * @returns {MatcherView}
     *
     * @example
     * const view = matcher.readOnly();
     * // pass view to callbacks — it stays in sync automatically
     * view.matches(expr);       // ✓
     * view.getCurrentTag();     // ✓
     * // view.push(...)         // ✗ method does not exist — caught by TypeScript
     */
    readOnly() {
      return this._view;
    }
  };

  // node_modules/is-unsafe/src/contexts/html.js
  var HTML_PATTERNS = [
    {
      id: "html-script-open",
      description: "<script opening tag",
      pattern: /<script[\s>/]/i
    },
    {
      id: "html-script-close",
      description: "<\/script closing tag",
      pattern: /<\/script[\s>]/i
    },
    {
      id: "html-javascript-protocol",
      description: "javascript: URI scheme (with optional whitespace/encoding)",
      // Handles j&#x61;vascript:, j\u0061vascript:, and whitespace variants
      pattern: /j[\t\n\r ]*a[\t\n\r ]*v[\t\n\r ]*a[\t\n\r ]*s[\t\n\r ]*c[\t\n\r ]*r[\t\n\r ]*i[\t\n\r ]*p[\t\n\r ]*t[\t\n\r ]*:/i
    },
    {
      id: "html-vbscript-protocol",
      description: "vbscript: URI scheme",
      pattern: /vbscript[\t\n\r ]*:/i
    },
    {
      id: "html-data-html",
      description: "data:text/html URI \u2014 can execute scripts in browsers",
      pattern: /data[\t\n\r ]*:[\t\n\r ]*text\/html/i
    },
    {
      id: "html-data-xhtml",
      description: "data:application/xhtml+xml URI",
      pattern: /data[\t\n\r ]*:[\t\n\r ]*application\/xhtml/i
    },
    {
      id: "html-data-svg",
      description: "data:image/svg+xml URI \u2014 can execute scripts",
      pattern: /data[\t\n\r ]*:[\t\n\r ]*image\/svg\+xml/i
    },
    {
      id: "html-inline-event-handler",
      description: "Inline event handler attributes: onclick=, onerror=, onload=, etc.",
      // \bon ensures we match a word boundary so "phonetic=" is not caught
      pattern: /\bon\w{1,30}\s*=/i
    },
    {
      id: "html-entity-obfuscated-script",
      description: "HTML-entity-encoded <script (e.g. &#x3C;script or &lt;script)",
      // Entities include optional trailing semicolon: &#x3C; or &#x3C (both valid in HTML5)
      pattern: /(?:&#x0*3[Cc];?|&#0*60;?|&lt;)\s*script/i
    },
    {
      id: "html-entity-obfuscated-javascript",
      description: 'HTML-entity-encoded javascript: (partial \u2014 catches common &#106; or &#x6a; for "j")',
      pattern: /(?:&#x0*6[Aa];?|&#0*106;?)\s*(?:&#x0*61;?|a)[\s\S]{0,80}script\s*:/i
    },
    {
      id: "html-style-expression",
      description: "CSS expression() \u2014 IE-era code execution in style attributes",
      pattern: /style[\s\S]{0,20}expression\s*\(/i
    },
    {
      id: "html-object-embed",
      description: "<object or <embed tags that can load active content",
      pattern: /<(?:object|embed)[\s>/]/i
    },
    {
      id: "html-base-tag",
      description: "<base href= \u2014 can hijack all relative URLs on a page",
      pattern: /<base[\s>]/i
    },
    {
      id: "html-meta-refresh",
      description: '<meta http-equiv="refresh" \u2014 can redirect users',
      pattern: /<meta[\s\S]{0,40}http-equiv[\s\S]{0,20}refresh/i
    },
    {
      id: "html-srcdoc",
      description: "srcdoc= attribute on iframes \u2014 embeds HTML that can run scripts",
      pattern: /srcdoc\s*=/i
    },
    {
      id: "html-iframe",
      description: "<iframe tag",
      pattern: /<iframe[\s>/]/i
    },
    {
      id: "html-form",
      description: "<form tag \u2014 can be used for phishing / credential harvesting injection",
      pattern: /<form[\s>/]/i
    }
  ];
  var html_default = HTML_PATTERNS;

  // node_modules/is-unsafe/src/contexts/xml.js
  var XML_PATTERNS = [
    {
      id: "xml-cdata-injection",
      description: "CDATA section injection: <![CDATA[ breaks out of text node context",
      pattern: /<!\[CDATA\[/i
    },
    {
      id: "xml-cdata-close",
      description: "CDATA close sequence: ]]> can terminate an enclosing CDATA section",
      pattern: /\]\]>/
    },
    {
      id: "xml-processing-instruction",
      description: "XML processing instruction: <?xml-stylesheet or <?php etc.",
      pattern: /<\?(?:xml[\- ]|php|asp)/i
    },
    {
      id: "xml-doctype-injection",
      description: "DOCTYPE declaration embedded in content \u2014 can define entities",
      // Match <!DOCTYPE followed by end-of-string, whitespace, or [ (internal subset)
      pattern: /<!DOCTYPE(?:[\s[]|$)/i
    },
    {
      id: "xml-entity-system",
      description: "SYSTEM keyword \u2014 used in external entity declarations (XXE)",
      pattern: /\bSYSTEM\s+["']/i
    },
    {
      id: "xml-entity-public",
      description: "PUBLIC keyword \u2014 used in external entity declarations (XXE)",
      pattern: /\bPUBLIC\s+["']/i
    },
    {
      id: "xml-entity-declaration",
      description: "<!ENTITY declaration \u2014 defines entities, potential XXE or entity expansion",
      pattern: /<!ENTITY[\s%]/i
    },
    {
      id: "xml-billion-laughs",
      description: "Entity reference chaining / billion laughs: repeated &eX; style references",
      // Heuristic: 3+ consecutive entity refs suggests expansion attack
      pattern: /(?:&\w{1,20};){3,}/
    },
    {
      id: "xml-namespace-confusion",
      description: "xmlns: attribute injection \u2014 can redefine namespaces to confuse parsers",
      // pattern: /\bxmlns\s*(?::\w{1,40})?\s*=/i,
      pattern: /\bxmlns(?::\w{1,40})?\s*=/i
    },
    {
      id: "xml-comment-injection",
      description: "<!-- comment injection \u2014 can hide content from some parsers",
      pattern: /<!--/
    },
    {
      id: "xml-comment-close",
      description: "--> closes an enclosing XML comment",
      pattern: /-->/
    },
    {
      id: "xml-pi-close",
      description: "?> closes an enclosing processing instruction",
      pattern: /\?>/
    }
  ];
  var xml_default = XML_PATTERNS;

  // node_modules/is-unsafe/src/contexts/svg.js
  var SVG_PATTERNS = [
    {
      id: "svg-script-element",
      description: "<script element inside SVG executes JavaScript",
      pattern: /<script[\s>/]/i
    },
    {
      id: "svg-xlink-href-javascript",
      description: "xlink:href with javascript: \u2014 classic SVG XSS via <a> or <use>",
      pattern: /xlink\s*:\s*href\s*=\s*["']?\s*javascript\s*:/i
    },
    {
      id: "svg-href-javascript",
      description: "href= with javascript: in SVG context (<a>, <animate>, etc.)",
      pattern: /href\s*=\s*["']?\s*javascript\s*:/i
    },
    {
      id: "svg-foreignobject",
      description: "<foreignObject embeds HTML inside SVG \u2014 can execute scripts",
      pattern: /<foreignObject[\s>/]/i
    },
    {
      id: "svg-use-external",
      description: "<use xlink:href or href pointing to external resource (non-fragment URL)",
      // Match <use with href= where the value starts with a non-# character (external URL)
      // [\"'][^#] catches quoted values not starting with #; [^\"'#\s>] catches unquoted
      pattern: /<use[\s\S]{0,60}(?:xlink\s*:\s*)?href\s*=\s*(?:["'][^#]|[^"'#\s>])/i
    },
    {
      id: "svg-animate-href",
      description: '<animate attributeName="href" \u2014 can dynamically change href to javascript:',
      pattern: /<animate[\s\S]{0,80}attributeName\s*=\s*["'][\s]*href["']/i
    },
    {
      id: "svg-animate-xlinkhref",
      description: '<animate attributeName="xlink:href"',
      pattern: /<animate[\s\S]{0,80}attributeName\s*=\s*["'][\s]*xlink\s*:\s*href["']/i
    },
    {
      id: "svg-set-javascript",
      description: '<set to="javascript:..." \u2014 sets an attribute to a javascript: URI',
      pattern: /<set[\s\S]{0,80}to\s*=\s*["']?\s*javascript\s*:/i
    },
    {
      id: "svg-event-handler",
      description: "SVG-specific event handler attributes: onload=, onerror=, onactivate=, etc.",
      pattern: /\bon(?:load|error|activate|begin|end|repeat|focus|blur|click|mouse\w{1,20}|key\w{1,20})\s*=/i
    },
    {
      id: "svg-handler-generic",
      description: "Generic on* handler catch-all for SVG attributes",
      pattern: /\bon\w{1,30}\s*=/i
    },
    {
      id: "svg-filter-feimage",
      description: "<feImage href= \u2014 filter primitive that can load external resources",
      pattern: /<feImage[\s\S]{0,80}(?:xlink\s*:\s*)?href\s*=/i
    },
    {
      id: "svg-image-external",
      description: "<image xlink:href with http/https or javascript protocol",
      pattern: /<image[\s\S]{0,80}(?:xlink\s*:\s*)?href\s*=\s*["']?\s*(?:https?|javascript)\s*:/i
    },
    {
      id: "svg-style-javascript",
      description: "style= attribute containing javascript: (e.g. background:url(javascript:...))",
      pattern: /style\s*=[\s\S]{0,60}javascript\s*:/i
    }
  ];
  var svg_default = SVG_PATTERNS;

  // node_modules/is-unsafe/src/contexts/sql.js
  var SQL_PATTERNS = [
    {
      id: "sql-block-comment-open",
      description: "SQL block comment open: /* ... */ \u2014 unusual in legitimate user text",
      pattern: /\/\*/
    },
    {
      id: "sql-union-select",
      description: "UNION SELECT \u2014 most common SQL injection aggregation attack",
      pattern: /\bUNION\s{1,20}(?:ALL\s{1,20})?SELECT\b/i
    },
    {
      id: "sql-drop-table",
      description: "DROP TABLE \u2014 destructive DDL injection",
      pattern: /\bDROP\s{1,20}TABLE\b/i
    },
    {
      id: "sql-drop-database",
      description: "DROP DATABASE \u2014 destructive DDL injection",
      pattern: /\bDROP\s{1,20}DATABASE\b/i
    },
    {
      id: "sql-insert-into",
      description: "INSERT INTO \u2014 data injection",
      pattern: /\bINSERT\s{1,20}INTO\b/i
    },
    {
      id: "sql-delete-from",
      description: "DELETE FROM \u2014 data deletion injection",
      pattern: /\bDELETE\s{1,20}FROM\b/i
    },
    {
      id: "sql-update-set",
      description: "UPDATE ... SET \u2014 data modification injection",
      // Allows arbitrary content between UPDATE and SET (table name, alias, etc.)
      pattern: /\bUPDATE\b[\s\S]{1,60}\bSET\b/i
    },
    {
      id: "sql-exec-xp",
      description: "EXEC xp_ \u2014 MSSQL extended stored procedure execution",
      pattern: /\bEXEC(?:UTE)?\s{1,20}xp_/i
    },
    {
      id: "sql-tautology-string",
      description: `Classic string tautology: ' OR '1'='1 or " OR "1"="1"`,
      // Last quote is optional — injection may truncate it: ' OR '1'='1--
      pattern: /'\s{0,10}OR\s{0,10}'[^']{0,20}'\s*=\s*'[^']{0,20}/i
    },
    {
      id: "sql-tautology-numeric",
      description: "Numeric tautology: OR 1=1",
      pattern: /\bOR\s{1,10}1\s*=\s*1\b/i
    },
    {
      id: "sql-always-true-zero",
      description: "Numeric tautology: OR 0=0",
      pattern: /\bOR\s{1,10}0\s*=\s*0\b/i
    },
    {
      id: "sql-sleep-benchmark",
      description: "Time-based blind injection: SLEEP() or BENCHMARK()",
      pattern: /\b(?:SLEEP|BENCHMARK)\s*\(/i
    },
    {
      id: "sql-waitfor-delay",
      description: "MSSQL time-based blind injection: WAITFOR DELAY",
      pattern: /\bWAITFOR\s{1,20}DELAY\b/i
    },
    {
      id: "sql-char-function",
      description: "CHAR() function \u2014 used to obfuscate injected strings",
      pattern: /\bCHAR\s*\(\s*\d{1,3}/i
    },
    {
      id: "sql-information-schema",
      description: "INFORMATION_SCHEMA \u2014 reconnaissance query for table/column enumeration",
      pattern: /\bINFORMATION_SCHEMA\b/i
    }
  ];
  var sql_default = SQL_PATTERNS;

  // node_modules/is-unsafe/src/contexts/shell.js
  var SHELL_PATTERNS = [
    {
      id: "shell-path-traversal-unix",
      description: "Unix path traversal: ../  \u2014 climbing the directory tree",
      pattern: /\.\.\//
    },
    {
      id: "shell-path-traversal-windows",
      description: "Windows path traversal: ..\\ \u2014 climbing the directory tree",
      pattern: /\.\.\\/
    },
    {
      id: "shell-path-traversal-encoded",
      description: "URL-encoded path traversal: %2e%2e or %2f variants",
      pattern: /%2e%2e|%2f\.\.|\.\.%2f/i
    },
    {
      id: "shell-null-byte",
      description: "Null byte injection: \\x00 or %00 \u2014 truncates strings in C-backed functions",
      pattern: /\x00|%00/
    },
    {
      id: "shell-semicolon",
      description: "Semicolon command separator: cmd1; cmd2",
      pattern: /;/
    },
    {
      id: "shell-pipe",
      description: "Pipe operator: cmd1 | cmd2",
      pattern: /\|/
    },
    {
      id: "shell-and-operator",
      description: "AND operator: cmd1 && cmd2",
      pattern: /&&/
    },
    {
      id: "shell-or-operator",
      description: "OR operator: cmd1 || cmd2",
      pattern: /\|\|/
    },
    {
      id: "shell-backtick",
      description: "Backtick command substitution: `cmd`",
      pattern: /`/
    },
    {
      id: "shell-dollar-paren",
      description: "Dollar-paren command substitution: $(cmd)",
      pattern: /\$\(/
    },
    {
      id: "shell-dollar-brace",
      description: "Dollar-brace variable expansion: ${var} \u2014 can be abused for injection",
      pattern: /\$\{/
    },
    {
      id: "shell-redirect-out",
      description: "Output redirection: cmd > file or cmd >> file",
      pattern: />{1,2}/
    },
    {
      id: "shell-redirect-in",
      description: "Input redirection: cmd < file",
      pattern: /</
    },
    {
      id: "shell-newline-injection",
      description: "Newline injection: \\n or \\r \u2014 can inject new shell commands",
      pattern: /[\n\r]/
    },
    {
      id: "shell-glob-star",
      description: "Glob expansion: * or ? \u2014 can expand to unintended files",
      // Only flag when combined with path separators to reduce false positives
      pattern: /[/\\][*?]/
    },
    {
      id: "shell-absolute-root",
      description: "Absolute root path injection: string starting with / or \\ (Windows UNC)",
      pattern: /^(?:\/|\\\\)/
    },
    {
      id: "shell-windows-drive",
      description: "Windows drive letter path injection: C:\\ or D:/",
      pattern: /^[a-zA-Z]:[/\\]/
    },
    {
      id: "shell-curl-wget",
      description: "curl/wget with URL or flags \u2014 can exfiltrate data or download payloads",
      // Require a URL scheme (http/https/ftp) or a flag (-) to reduce false positives
      // "curl is a tool" won't match; "curl http://..." or "curl -s ..." will
      pattern: /\b(?:curl|wget)\s+(?:https?:\/\/|ftp:\/\/|-)/i
    }
  ];
  var shell_default = SHELL_PATTERNS;

  // node_modules/is-unsafe/src/contexts/redos.js
  var REDOS_PATTERNS = [
    {
      id: "redos-nested-quantifier-plus",
      description: "Nested + quantifier inside a group with outer quantifier: (a+)+, (.+b)*, etc.",
      // Matches any group containing a + quantifier, with an outer * or + — catches (a+)+, (.+b)*, etc.
      pattern: /\([^)]*\+[^)]*\)[+*]/
    },
    {
      id: "redos-nested-quantifier-star",
      description: "Nested * quantifier: (a*)* or (a*)+ \u2014 catastrophic backtracking",
      pattern: /\([^)]*\*[^)]*\)[*+]/
    },
    {
      id: "redos-nested-groups",
      description: "Doubly nested quantified groups: ((a+)+) \u2014 guaranteed catastrophic",
      pattern: /\(\([^)]{0,40}\)[+*]\)[+*]/
    },
    {
      id: "redos-alternation-overlap",
      description: "Overlapping alternation under quantifier: (a|a)+ \u2014 ambiguous NFA paths",
      // Detect repeated identical alternatives under a quantifier
      pattern: /\(([^|()]{1,20})\|(?:\1)(?:\|[^|()]{1,20}){0,5}\)[+*?]{1,2}/
    },
    {
      id: "redos-star-plus-concat",
      description: "(x*x)+ pattern \u2014 triggers super-linear backtracking",
      pattern: /\([^)]{0,10}\*[^)]{0,10}\)[+*]/
    },
    {
      id: "redos-dot-star-greedy",
      description: "(.*){n,} or (.+){n,} \u2014 repeated greedy dot quantifiers",
      pattern: /\(\.[*+]\)\{?\d/
    },
    {
      id: "redos-large-repetition",
      description: "Very large fixed or range repetition count {1000,} or {1000,n} \u2014 denial of service via backtracking",
      // Matches { followed by 4+ digits (≥1000), then optional ,digits }
      pattern: /\{\d{4,}(?:,\d*)?\}/
    },
    {
      id: "redos-catastrophic-alternation",
      description: "Long alternation with many similar branches \u2014 polynomial backtracking risk",
      // Heuristic: 10+ pipe-separated alternatives in a single group
      pattern: /\([^)]{0,200}(?:\|[^|)]{0,50}){9,}\)/
    }
  ];
  var redos_default = REDOS_PATTERNS;

  // node_modules/is-unsafe/src/contexts/nosql.js
  var sep = `["'\\s]*:`;
  var NOSQL_PATTERNS = [
    // ─── MongoDB $ operator injection ────────────────────────────────────────
    {
      id: "nosql-where-operator",
      description: "$where \u2014 executes arbitrary JavaScript server-side in MongoDB",
      pattern: new RegExp(`\\$where${sep}`, "i")
    },
    {
      id: "nosql-ne-operator",
      description: '$ne \u2014 "not equal" operator used to bypass equality checks',
      pattern: new RegExp(`\\$ne${sep}`, "i")
    },
    {
      id: "nosql-gt-operator",
      description: '$gt \u2014 "greater than" used to bypass password/value checks',
      pattern: new RegExp(`\\$gte?${sep}`, "i")
    },
    {
      id: "nosql-lt-operator",
      description: '$lt / $lte \u2014 "less than" bypass variants',
      pattern: new RegExp(`\\$lte?${sep}`, "i")
    },
    {
      id: "nosql-regex-operator",
      description: "$regex \u2014 can be used to extract data character by character (blind injection)",
      pattern: new RegExp(`\\$regex${sep}`, "i")
    },
    {
      id: "nosql-or-operator",
      description: "$or \u2014 logical OR; used to create always-true conditions",
      pattern: new RegExp(`\\$or${sep}\\s*\\[`, "i")
    },
    {
      id: "nosql-and-operator",
      description: "$and \u2014 logical AND operator injection",
      pattern: new RegExp(`\\$and${sep}\\s*\\[`, "i")
    },
    {
      id: "nosql-nor-operator",
      description: "$nor \u2014 logical NOR operator injection",
      pattern: new RegExp(`\\$nor${sep}\\s*\\[`, "i")
    },
    {
      id: "nosql-exists-operator",
      description: "$exists \u2014 can enumerate fields to determine schema",
      pattern: new RegExp(`\\$exists${sep}`, "i")
    },
    {
      id: "nosql-in-operator",
      description: "$in \u2014 matches any value in a list; can enumerate values",
      pattern: new RegExp(`\\$in${sep}\\s*\\[`, "i")
    },
    {
      id: "nosql-expr-operator",
      description: "$expr \u2014 allows aggregation expressions in queries (MongoDB 3.6+)",
      pattern: new RegExp(`\\$expr${sep}`, "i")
    },
    {
      id: "nosql-function-operator",
      description: "$function \u2014 executes arbitrary JavaScript in MongoDB 4.4+",
      pattern: new RegExp(`\\$function${sep}`, "i")
    },
    {
      id: "nosql-accumulator-operator",
      description: "$accumulator \u2014 custom aggregation with arbitrary JS execution",
      pattern: new RegExp(`\\$accumulator${sep}`, "i")
    },
    // ─── Prototype pollution ─────────────────────────────────────────────────
    {
      id: "nosql-proto-pollution",
      description: "__proto__ \u2014 prototype pollution via object key injection",
      pattern: /__proto__/
    },
    {
      id: "nosql-constructor-prototype",
      description: "constructor.prototype \u2014 alternative prototype pollution vector (dot notation or JSON key)",
      // Matches dot-notation (obj.constructor.prototype) and JSON key adjacency
      // ("constructor": {"prototype": ...})
      pattern: /constructor[\s"':.,{\[]*prototype/i
    },
    {
      id: "nosql-proto-bracket",
      description: '["__proto__"] \u2014 bracket-notation prototype pollution',
      pattern: /\[["']__proto__["']\]/
    }
  ];
  var nosql_default = NOSQL_PATTERNS;

  // node_modules/is-unsafe/src/contexts/log.js
  var LOG_PATTERNS = [
    // ─── CRLF / newline injection ─────────────────────────────────────────────
    {
      id: "log-crlf-injection",
      description: "CRLF injection: literal \\r or \\n embeds fake log lines",
      pattern: /[\r\n]/
    },
    {
      id: "log-url-encoded-crlf",
      description: "URL-encoded CRLF: %0d, %0a, %0D, %0A \u2014 decoded by some log parsers",
      pattern: /%0[dDaA]/
    },
    {
      id: "log-unicode-newline",
      description: "Unicode newline variants: U+2028 (line separator), U+2029 (paragraph separator)",
      pattern: /[\u2028\u2029]/
    },
    // ─── Log4Shell / JNDI injection (CVE-2021-44228) ─────────────────────────
    {
      id: "log-log4shell-jndi",
      description: "Log4Shell: ${jndi:...} triggers remote code execution in Apache Log4j",
      pattern: /\$\{jndi\s*:/i
    },
    {
      id: "log-log4shell-obfuscated",
      description: "Obfuscated Log4Shell: ${::-j}... lookup-bypass prefix used to evade WAF detection",
      // ${::- is the Log4j lookup-bypass escape sequence; presence alone is suspicious
      pattern: /\$\{::-/
    },
    {
      id: "log-log4j-lookup",
      description: "Log4j lookup syntax: ${env:...}, ${sys:...}, ${ctx:...} \u2014 data exfiltration",
      pattern: /\$\{(?:env|sys|ctx|main|map|sd|web|docker|k8s|spring)\s*:/i
    },
    // ─── Server-Side Template Injection (SSTI) in log messages ───────────────
    {
      id: "log-ssti-double-brace",
      description: "SSTI double-brace: {{expression}} \u2014 Jinja2, Twig, Handlebars, etc.",
      pattern: /\{\{[\s\S]{0,80}\}\}/
    },
    {
      id: "log-ssti-hash-brace",
      description: "SSTI hash-brace: #{expression} \u2014 Thymeleaf, Velocity, Ruby ERB",
      pattern: /#\{[\s\S]{0,80}\}/
    },
    {
      id: "log-ssti-dollar-brace",
      description: "SSTI/EL injection: ${expression with operators or method calls} \u2014 JSP EL, Freemarker, SpEL",
      // Require that the ${...} content looks like an expression, not a plain variable name.
      // Flags if the content contains: . ( * + operators, or known SSTI keywords.
      // This avoids flagging ${PATH}, ${HOME} etc. (plain shell variables).
      pattern: /\$\{[^}]*(?:\.|\(|\*|\+|\bclass\b|\bruntime\b|\bprocess\b|\bexec\b)[^}]{0,80}\}/i
    },
    {
      id: "log-ssti-percent-tag",
      description: "SSTI ERB/ASP tag: <%= expression %> \u2014 Ruby ERB, ASP",
      pattern: /<%=[\s\S]{0,80}%>/
    },
    // ─── Null byte ────────────────────────────────────────────────────────────
    {
      id: "log-null-byte",
      description: "Null byte: \\x00 or %00 \u2014 can truncate log entries in C-backed loggers",
      pattern: /\x00|%00/
    },
    // ─── ANSI escape injection ────────────────────────────────────────────────
    {
      id: "log-ansi-escape",
      description: "ANSI escape sequence: ESC[ \u2014 can manipulate terminal output when logs are tailed",
      pattern: /\x1b\[/
    }
  ];
  var log_default = LOG_PATTERNS;

  // node_modules/is-unsafe/src/contexts/sql-strict.js
  var SQL_STRICT_EXTRA = [
    {
      id: "sql-line-comment",
      description: "SQL line comment: -- followed by whitespace or end of string",
      pattern: /--(?:\s|$)/
    },
    {
      id: "sql-stacked-query",
      description: "Stacked queries: semicolon immediately followed by a SQL keyword",
      pattern: /;\s{0,10}(?:SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC)\b/i
    },
    {
      id: "sql-hex-encoding",
      description: "Hex-encoded string injection: 0x41414141 style (MySQL)",
      pattern: /\b0x[0-9a-f]{4,}/i
    }
  ];
  var SQL_STRICT_PATTERNS = [...sql_default, ...SQL_STRICT_EXTRA];
  var sql_strict_default = SQL_STRICT_PATTERNS;

  // node_modules/is-unsafe/src/util/decode-entities.js
  var NAMED = Object.freeze({
    colon: ":",
    Tab: "	",
    NewLine: "\n"
  });
  var ENTITY_RE = /&(?:#[xX]0*([0-9a-fA-F]{1,6});?|#0*([0-9]{1,7});?|([a-zA-Z][a-zA-Z0-9]{1,15});)/g;
  function decodeEntities(input) {
    if (input.indexOf("&") === -1) return input;
    return input.replace(ENTITY_RE, (match, hex, dec, name) => {
      if (name !== void 0) {
        return Object.prototype.hasOwnProperty.call(NAMED, name) ? NAMED[name] : match;
      }
      const cp = hex !== void 0 ? parseInt(hex, 16) : parseInt(dec, 10);
      if (!Number.isFinite(cp) || cp > 1114111) return match;
      return String.fromCodePoint(cp);
    });
  }

  // node_modules/is-unsafe/src/index.js
  html_default.label = "HTML";
  xml_default.label = "XML";
  svg_default.label = "SVG";
  html_default.decodeEntities = true;
  xml_default.decodeEntities = true;
  svg_default.decodeEntities = true;
  sql_default.label = "SQL";
  sql_strict_default.label = "SQL-STRICT";
  shell_default.label = "SHELL";
  redos_default.label = "REDOS";
  nosql_default.label = "NOSQL";
  log_default.label = "LOG";
  var VALID_CONTEXTS = Object.freeze({
    HTML: html_default,
    XML: xml_default,
    SVG: svg_default,
    SQL: sql_default,
    "SQL-STRICT": sql_strict_default,
    SHELL: shell_default,
    REDOS: redos_default,
    NOSQL: nosql_default,
    LOG: log_default
  });
  function assertString(value) {
    if (typeof value !== "string") {
      throw new TypeError(
        `is-unsafe: first argument must be a string, got ${typeof value}`
      );
    }
  }
  function assertContext(context) {
    if (context instanceof RegExp) return;
    if (Array.isArray(context)) {
      if (context.length === 0) {
        throw new TypeError("is-unsafe: context must not be an empty array");
      }
      if (Array.isArray(context[0])) {
        for (const list of context) {
          if (!Array.isArray(list) || list.length === 0) {
            throw new TypeError(
              "is-unsafe: each context in the array must be a non-empty pattern array (PatternList)"
            );
          }
        }
      }
      return;
    }
    throw new TypeError(
      `is-unsafe: second argument must be a PatternList (e.g. HTML), an array of PatternLists (e.g. [HTML, XML]), or a RegExp. Got: ${typeof context}`
    );
  }
  function normalise(context) {
    if (context instanceof RegExp) return { lists: null, regex: context };
    if (Array.isArray(context[0])) return { lists: context, regex: null };
    return { lists: [context], regex: null };
  }
  function decodedCopy(value, list) {
    if (!list.decodeEntities) return null;
    const decoded = decodeEntities(value);
    return decoded === value ? null : decoded;
  }
  function matchList(value, list) {
    const label = list.label ?? "CUSTOM";
    const decoded = decodedCopy(value, list);
    for (const rule of list) {
      if (rule.pattern.test(value) || decoded !== null && rule.pattern.test(decoded)) {
        return { context: label, id: rule.id, description: rule.description, pattern: rule.pattern };
      }
    }
    return null;
  }
  function isUnsafe(value, context) {
    assertString(value);
    assertContext(context);
    const { lists, regex } = normalise(context);
    if (regex) return regex.test(value);
    for (const list of lists) {
      if (matchList(value, list) !== null) return true;
    }
    return false;
  }

  // node_modules/fast-xml-parser/src/xmlparser/OrderedObjParser.js
  function extractRawAttributes(prefixedAttrs, options) {
    if (!prefixedAttrs) return {};
    const attrs = options.attributesGroupName ? prefixedAttrs[options.attributesGroupName] : prefixedAttrs;
    if (!attrs) return {};
    const rawAttrs = {};
    for (const key in attrs) {
      if (key.startsWith(options.attributeNamePrefix)) {
        const rawName = key.substring(options.attributeNamePrefix.length);
        rawAttrs[rawName] = attrs[key];
      } else {
        rawAttrs[key] = attrs[key];
      }
    }
    return rawAttrs;
  }
  function extractNamespace(rawTagName) {
    if (!rawTagName || typeof rawTagName !== "string") return void 0;
    const colonIndex = rawTagName.indexOf(":");
    if (colonIndex !== -1 && colonIndex > 0) {
      const ns = rawTagName.substring(0, colonIndex);
      if (ns !== "xmlns") {
        return ns;
      }
    }
    return void 0;
  }
  var OrderedObjParser = class {
    constructor(options, externalEntities) {
      this.options = options;
      this.currentNode = null;
      this.tagsNodeStack = [];
      this.parseXml = parseXml;
      this.parseTextData = parseTextData;
      this.resolveNameSpace = resolveNameSpace;
      this.buildAttributesMap = buildAttributesMap;
      this.isItStopNode = isItStopNode;
      this.replaceEntitiesValue = replaceEntitiesValue;
      this.readStopNodeData = readStopNodeData;
      this.saveTextToParentTag = saveTextToParentTag;
      this.addChild = addChild;
      this.ignoreAttributesFn = getIgnoreAttributesFn(this.options.ignoreAttributes);
      this.entityExpansionCount = 0;
      this.currentExpandedLength = 0;
      this.doctypefound = false;
      let namedEntities = { ...XML };
      if (this.options.entityDecoder) {
        this.entityDecoder = this.options.entityDecoder;
      } else {
        if (typeof this.options.htmlEntities === "object") namedEntities = this.options.htmlEntities;
        else if (this.options.htmlEntities === true) namedEntities = { ...COMMON_HTML, ...CURRENCY };
        this.entityDecoder = new EntityDecoder({
          namedEntities: { ...namedEntities, ...externalEntities },
          numericAllowed: this.options.htmlEntities,
          limit: {
            maxTotalExpansions: this.options.processEntities.maxTotalExpansions,
            maxExpandedLength: this.options.processEntities.maxExpandedLength,
            applyLimitsTo: this.options.processEntities.appliesTo
          },
          // onExternalEntity: (name, value) => isUnsafe(value) ? 'block' : 'allow',
          onInputEntity: (name, value) => (
            //TODO: VALID_CONTEXTS.HTML should be set only if this.options.htmlEntities
            isUnsafe(value, [html_default, xml_default]) ? ENTITY_ACTION.BLOCK : ENTITY_ACTION.ALLOW
          )
          //postCheck: resolved => resolved
        });
      }
      this.matcher = new Matcher();
      this.readonlyMatcher = this.matcher.readOnly();
      this.isCurrentNodeStopNode = false;
      this.stopNodeExpressionsSet = new ExpressionSet();
      const stopNodesOpts = this.options.stopNodes;
      if (stopNodesOpts && stopNodesOpts.length > 0) {
        for (let i = 0; i < stopNodesOpts.length; i++) {
          const stopNodeExp = stopNodesOpts[i];
          if (typeof stopNodeExp === "string") {
            this.stopNodeExpressionsSet.add(new Expression(stopNodeExp));
          } else if (stopNodeExp instanceof Expression) {
            this.stopNodeExpressionsSet.add(stopNodeExp);
          }
        }
        this.stopNodeExpressionsSet.seal();
      }
    }
  };
  function parseTextData(val, tagName, jPath, dontTrim, hasAttributes, isLeafNode, escapeEntities) {
    const options = this.options;
    if (val !== void 0) {
      if (options.trimValues && !dontTrim) {
        val = val.trim();
      }
      if (val.length > 0) {
        if (!escapeEntities) val = this.replaceEntitiesValue(val, tagName, jPath);
        const jPathOrMatcher = options.jPath ? jPath.toString() : jPath;
        const newval = options.tagValueProcessor(tagName, val, jPathOrMatcher, hasAttributes, isLeafNode);
        if (newval === null || newval === void 0) {
          return val;
        } else if (typeof newval !== typeof val || newval !== val) {
          return newval;
        } else if (options.trimValues) {
          return parseValue(val, options.parseTagValue, options.numberParseOptions);
        } else {
          const trimmedVal = val.trim();
          if (trimmedVal === val) {
            return parseValue(val, options.parseTagValue, options.numberParseOptions);
          } else {
            return val;
          }
        }
      }
    }
  }
  function resolveNameSpace(tagname) {
    if (this.options.removeNSPrefix) {
      const tags = tagname.split(":");
      const prefix = tagname.charAt(0) === "/" ? "/" : "";
      if (tags[0] === "xmlns") {
        return "";
      }
      if (tags.length === 2) {
        tagname = prefix + tags[1];
      }
    }
    return tagname;
  }
  var attrsRegx = /([^\s=]+)\s*(=\s*(?:"([^"]*)"|'([^']*)'))?/gm;
  function attrValue(match) {
    return match[3] !== void 0 ? match[3] : match[4];
  }
  function buildAttributesMap(attrStr, jPath, tagName, force = false) {
    const options = this.options;
    if (force === true || options.ignoreAttributes !== true && typeof attrStr === "string") {
      const matches = getAllMatches(attrStr, attrsRegx);
      const len = matches.length;
      const attrs = {};
      const processedVals = new Array(len);
      let hasRawAttrs = false;
      const rawAttrsForMatcher = {};
      for (let i = 0; i < len; i++) {
        const attrName = this.resolveNameSpace(matches[i][1]);
        const oldVal = attrValue(matches[i]);
        if (attrName.length && oldVal !== void 0) {
          let val = oldVal;
          if (options.trimValues) val = val.trim();
          val = this.replaceEntitiesValue(val, tagName, this.readonlyMatcher);
          processedVals[i] = val;
          rawAttrsForMatcher[attrName] = val;
          hasRawAttrs = true;
        }
      }
      if (hasRawAttrs && typeof jPath === "object" && jPath.updateCurrent) {
        jPath.updateCurrent(rawAttrsForMatcher);
      }
      const jPathStr = options.jPath ? jPath.toString() : this.readonlyMatcher;
      let hasAttrs = false;
      for (let i = 0; i < len; i++) {
        const attrName = this.resolveNameSpace(matches[i][1]);
        if (this.ignoreAttributesFn(attrName, jPathStr)) continue;
        let aName = options.attributeNamePrefix + attrName;
        if (attrName.length) {
          if (options.transformAttributeName) {
            aName = options.transformAttributeName(aName);
          }
          aName = sanitizeName(aName, options);
          if (attrValue(matches[i]) !== void 0) {
            const oldVal = processedVals[i];
            const newVal = options.attributeValueProcessor(attrName, oldVal, jPathStr);
            if (newVal === null || newVal === void 0) {
              attrs[aName] = oldVal;
            } else if (typeof newVal !== typeof oldVal || newVal !== oldVal) {
              attrs[aName] = newVal;
            } else {
              attrs[aName] = parseValue(oldVal, options.parseAttributeValue, options.numberParseOptions);
            }
            hasAttrs = true;
          } else if (options.allowBooleanAttributes) {
            attrs[aName] = true;
            hasAttrs = true;
          }
        }
      }
      if (!hasAttrs) return;
      if (options.attributesGroupName && !options.preserveOrder) {
        const attrCollection = {};
        attrCollection[options.attributesGroupName] = attrs;
        return attrCollection;
      }
      return attrs;
    }
  }
  var parseXml = function(xmlData) {
    const options = this.options;
    const crlfPositions = options.captureMetaData ? [] : void 0;
    xmlData = xmlData.replace(/\r\n?/g, options.captureMetaData ? (newline, index) => {
      if (newline.length === 2) {
        crlfPositions.push(index - crlfPositions.length);
      }
      return "\n";
    } : "\n");
    const xmlObj = new XmlNode("!xml");
    let currentNode = xmlObj;
    let textData = "";
    this.matcher.reset();
    this.entityDecoder.reset();
    this.entityExpansionCount = 0;
    this.currentExpandedLength = 0;
    this.doctypefound = false;
    const docTypeReader = new DocTypeReader(options.processEntities);
    const xmlLen = xmlData.length;
    for (let i = 0; i < xmlLen; i++) {
      const ch = xmlData[i];
      if (ch === "<") {
        const c1 = xmlData.charCodeAt(i + 1);
        if (c1 === 47) {
          const closeIndex = findClosingIndex(xmlData, ">", i, "Closing Tag is not closed.");
          let tagName = xmlData.substring(i + 2, closeIndex).trim();
          if (options.removeNSPrefix) {
            const colonIndex = tagName.indexOf(":");
            if (colonIndex !== -1) {
              tagName = tagName.substr(colonIndex + 1);
            }
          }
          tagName = transformTagName(options.transformTagName, tagName, "", options).tagName;
          if (currentNode) {
            textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
          }
          const lastTagName = this.matcher.getCurrentTag();
          if (tagName && options.unpairedTagsSet.has(tagName)) {
            throw new Error(`Unpaired tag can not be used as closing tag: </${tagName}>`);
          }
          if (lastTagName && options.unpairedTagsSet.has(lastTagName)) {
            this.matcher.pop();
            this.tagsNodeStack.pop();
          }
          this.matcher.pop();
          this.isCurrentNodeStopNode = false;
          currentNode = this.tagsNodeStack.pop() || xmlObj;
          if (options.captureMetaData && currentNode) {
            currentNode.addEndIndex(getOriginalIndex(closeIndex + 1, crlfPositions));
          }
          textData = "";
          i = closeIndex;
        } else if (c1 === 63) {
          let tagData = readTagExp(xmlData, i, false, "?>");
          if (!tagData) throw new Error("Pi Tag is not closed.");
          textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
          const attsMap = this.buildAttributesMap(tagData.tagExp, this.matcher, tagData.tagName, true);
          if (attsMap) {
            const ver = attsMap[this.options.attributeNamePrefix + "version"];
            this.entityDecoder.setXmlVersion(Number(ver) || 1);
            docTypeReader.setXmlVersion(Number(ver) || 1);
          }
          if (options.ignoreDeclaration && tagData.tagName === "?xml" || options.ignorePiTags) {
          } else {
            const childNode = new XmlNode(tagData.tagName);
            childNode.add(options.textNodeName, "");
            if (tagData.tagName !== tagData.tagExp && tagData.attrExpPresent && options.ignoreAttributes !== true) {
              childNode[":@"] = attsMap;
            }
            const startIndex = options.captureMetaData ? getOriginalIndex(i, crlfPositions) : i;
            this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
            if (options.captureMetaData) {
              currentNode.addEndIndex(getOriginalIndex(tagData.closeIndex + 2, crlfPositions));
            }
          }
          i = tagData.closeIndex + 1;
        } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 45 && xmlData.charCodeAt(i + 3) === 45) {
          const endIndex = findClosingIndex(xmlData, "-->", i + 4, "Comment is not closed.");
          if (options.commentPropName) {
            const comment = xmlData.substring(i + 4, endIndex - 2);
            textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
            currentNode.add(options.commentPropName, [{ [options.textNodeName]: comment }]);
          }
          i = endIndex;
        } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 68) {
          if (this.doctypefound) throw new Error("Multiple DOCTYPE declarations found.");
          this.doctypefound = true;
          const result = docTypeReader.readDocType(xmlData, i);
          this.entityDecoder.addInputEntities(result.entities);
          i = result.i;
        } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 91) {
          const closeIndex = findClosingIndex(xmlData, "]]>", i, "CDATA is not closed.") - 2;
          const tagExp = xmlData.substring(i + 9, closeIndex);
          textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
          let val = this.parseTextData(tagExp, currentNode.tagname, this.readonlyMatcher, true, false, true, true);
          if (val == void 0) val = "";
          if (options.cdataPropName) {
            currentNode.add(options.cdataPropName, [{ [options.textNodeName]: tagExp }]);
          } else {
            currentNode.add(options.textNodeName, val);
          }
          i = closeIndex + 2;
        } else {
          let result = readTagExp(xmlData, i, options.removeNSPrefix);
          if (!result) {
            const context = xmlData.substring(Math.max(0, i - 50), Math.min(xmlLen, i + 50));
            throw new Error(`readTagExp returned undefined at position ${i}. Context: "${context}"`);
          }
          let tagName = result.tagName;
          const rawTagName = result.rawTagName;
          let tagExp = result.tagExp;
          let attrExpPresent = result.attrExpPresent;
          let closeIndex = result.closeIndex;
          ({ tagName, tagExp } = transformTagName(options.transformTagName, tagName, tagExp, options));
          if (options.strictReservedNames && (tagName === options.commentPropName || tagName === options.cdataPropName || tagName === options.textNodeName || tagName === options.attributesGroupName)) {
            throw new Error(`Invalid tag name: ${tagName}`);
          }
          if (currentNode && textData) {
            if (currentNode.tagname !== "!xml") {
              textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher, false);
            }
          }
          const lastTag = currentNode;
          if (lastTag && options.unpairedTagsSet.has(lastTag.tagname)) {
            currentNode = this.tagsNodeStack.pop();
            this.matcher.pop();
          }
          let isSelfClosing = false;
          if (tagExp.length > 0 && tagExp.lastIndexOf("/") === tagExp.length - 1) {
            isSelfClosing = true;
            if (tagName[tagName.length - 1] === "/") {
              tagName = tagName.substr(0, tagName.length - 1);
              tagExp = tagName;
            } else {
              tagExp = tagExp.substr(0, tagExp.length - 1);
            }
            attrExpPresent = tagName !== tagExp;
          }
          let prefixedAttrs = null;
          let rawAttrs = {};
          let namespace = void 0;
          namespace = extractNamespace(rawTagName);
          if (tagName !== xmlObj.tagname) {
            this.matcher.push(tagName, {}, namespace);
          }
          if (tagName !== tagExp && attrExpPresent) {
            prefixedAttrs = this.buildAttributesMap(tagExp, this.matcher, tagName);
            if (prefixedAttrs) {
              rawAttrs = extractRawAttributes(prefixedAttrs, options);
            }
          }
          if (tagName !== xmlObj.tagname) {
            this.isCurrentNodeStopNode = this.isItStopNode();
          }
          const startIndex = options.captureMetaData ? getOriginalIndex(i, crlfPositions) : i;
          if (this.isCurrentNodeStopNode) {
            let tagContent = "";
            if (isSelfClosing) {
              i = result.closeIndex;
            } else if (options.unpairedTagsSet.has(tagName)) {
              i = result.closeIndex;
            } else {
              const result2 = this.readStopNodeData(xmlData, rawTagName, closeIndex + 1);
              if (!result2) throw new Error(`Unexpected end of ${rawTagName}`);
              i = result2.i;
              tagContent = result2.tagContent;
            }
            const childNode = new XmlNode(tagName);
            if (prefixedAttrs) {
              childNode[":@"] = prefixedAttrs;
            }
            childNode.add(options.textNodeName, tagContent);
            this.matcher.pop();
            this.isCurrentNodeStopNode = false;
            this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
            if (options.captureMetaData) {
              currentNode.addEndIndex(getOriginalIndex(i + 1, crlfPositions));
            }
          } else {
            if (isSelfClosing) {
              ({ tagName, tagExp } = transformTagName(options.transformTagName, tagName, tagExp, options));
              const childNode = new XmlNode(tagName);
              if (prefixedAttrs) {
                childNode[":@"] = prefixedAttrs;
              }
              this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
              if (options.captureMetaData) {
                currentNode.addEndIndex(getOriginalIndex(closeIndex + 1, crlfPositions));
              }
              this.matcher.pop();
              this.isCurrentNodeStopNode = false;
            } else if (options.unpairedTagsSet.has(tagName)) {
              const childNode = new XmlNode(tagName);
              if (prefixedAttrs) {
                childNode[":@"] = prefixedAttrs;
              }
              this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
              if (options.captureMetaData) {
                currentNode.addEndIndex(getOriginalIndex(result.closeIndex + 1, crlfPositions));
              }
              this.matcher.pop();
              this.isCurrentNodeStopNode = false;
              i = result.closeIndex;
              continue;
            } else {
              const childNode = new XmlNode(tagName);
              if (this.tagsNodeStack.length > options.maxNestedTags) {
                throw new Error("Maximum nested tags exceeded");
              }
              this.tagsNodeStack.push(currentNode);
              if (prefixedAttrs) {
                childNode[":@"] = prefixedAttrs;
              }
              this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
              currentNode = childNode;
            }
            textData = "";
            i = closeIndex;
          }
        }
      } else {
        textData += xmlData[i];
      }
    }
    return xmlObj.child;
  };
  function getOriginalIndex(index, crlfPositions) {
    let low = 0;
    let high = crlfPositions.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (crlfPositions[middle] < index) low = middle + 1;
      else high = middle;
    }
    return index + low;
  }
  function addChild(currentNode, childNode, matcher, startIndex) {
    if (!this.options.captureMetaData) startIndex = void 0;
    const jPathOrMatcher = this.options.jPath ? matcher.toString() : matcher;
    const result = this.options.updateTag(childNode.tagname, jPathOrMatcher, childNode[":@"]);
    if (result === false) {
    } else if (typeof result === "string") {
      childNode.tagname = result;
      currentNode.addChild(childNode, startIndex);
    } else {
      currentNode.addChild(childNode, startIndex);
    }
  }
  function replaceEntitiesValue(val, tagName, jPath) {
    const entityConfig = this.options.processEntities;
    if (!entityConfig || !entityConfig.enabled) {
      return val;
    }
    if (entityConfig.allowedTags) {
      const jPathOrMatcher = this.options.jPath ? jPath.toString() : jPath;
      const allowed = Array.isArray(entityConfig.allowedTags) ? entityConfig.allowedTags.includes(tagName) : entityConfig.allowedTags(tagName, jPathOrMatcher);
      if (!allowed) {
        return val;
      }
    }
    if (entityConfig.tagFilter) {
      const jPathOrMatcher = this.options.jPath ? jPath.toString() : jPath;
      if (!entityConfig.tagFilter(tagName, jPathOrMatcher)) {
        return val;
      }
    }
    return this.entityDecoder.decode(val);
  }
  function saveTextToParentTag(textData, parentNode, matcher, isLeafNode) {
    if (textData) {
      if (isLeafNode === void 0) isLeafNode = parentNode.child.length === 0;
      textData = this.parseTextData(
        textData,
        parentNode.tagname,
        matcher,
        false,
        parentNode[":@"] ? Object.keys(parentNode[":@"]).length !== 0 : false,
        isLeafNode
      );
      if (textData !== void 0 && textData !== "")
        parentNode.add(this.options.textNodeName, textData);
      textData = "";
    }
    return textData;
  }
  function isItStopNode() {
    if (this.stopNodeExpressionsSet.size === 0) return false;
    return this.matcher.matchesAny(this.stopNodeExpressionsSet);
  }
  function tagExpWithClosingIndex(xmlData, i, closingChar = ">") {
    const len = xmlData.length;
    const closeCode0 = closingChar.charCodeAt(0);
    const closeCode1 = closingChar.length > 1 ? closingChar.charCodeAt(1) : -1;
    let result = "";
    let segmentStart = i;
    for (let index = i; index < len; index++) {
      const code = xmlData.charCodeAt(index);
      if (code === 34 || code === 39) {
        index = xmlData.indexOf(xmlData[index], index + 1);
        if (index === -1) return;
      } else if (code === closeCode0) {
        if (closeCode1 !== -1) {
          if (xmlData.charCodeAt(index + 1) === closeCode1) {
            result += xmlData.substring(segmentStart, index);
            return { data: result, index };
          }
        } else {
          result += xmlData.substring(segmentStart, index);
          return { data: result, index };
        }
      } else if (code === 9) {
        result += xmlData.substring(segmentStart, index) + " ";
        segmentStart = index + 1;
      }
    }
  }
  function findClosingIndex(xmlData, str, i, errMsg) {
    const closingIndex = xmlData.indexOf(str, i);
    if (closingIndex === -1) {
      throw new Error(errMsg);
    } else {
      return closingIndex + str.length - 1;
    }
  }
  function findClosingChar(xmlData, char, i, errMsg) {
    const closingIndex = xmlData.indexOf(char, i);
    if (closingIndex === -1) throw new Error(errMsg);
    return closingIndex;
  }
  function readTagExp(xmlData, i, removeNSPrefix, closingChar = ">") {
    const result = tagExpWithClosingIndex(xmlData, i + 1, closingChar);
    if (!result) return;
    let tagExp = result.data;
    const closeIndex = result.index;
    const separatorIndex = tagExp.search(/\s/);
    let tagName = tagExp;
    let attrExpPresent = true;
    if (separatorIndex !== -1) {
      tagName = tagExp.substring(0, separatorIndex);
      tagExp = tagExp.substring(separatorIndex + 1).trimStart();
    }
    const rawTagName = tagName;
    if (removeNSPrefix) {
      const colonIndex = tagName.indexOf(":");
      if (colonIndex !== -1) {
        tagName = tagName.substr(colonIndex + 1);
        attrExpPresent = tagName !== result.data.substr(colonIndex + 1);
      }
    }
    return {
      tagName,
      tagExp,
      closeIndex,
      attrExpPresent,
      rawTagName
    };
  }
  function readStopNodeData(xmlData, tagName, i) {
    const startIndex = i;
    let openTagCount = 1;
    let lenient = false;
    let nextGt = -1;
    const xmllen = xmlData.length;
    for (; i < xmllen; i++) {
      if (xmlData[i] === "<") {
        const c1 = xmlData.charCodeAt(i + 1);
        if (c1 === 47) {
          const closeIndex = findClosingChar(xmlData, ">", i, `${tagName} is not closed`);
          let closeTagName = xmlData.substring(i + 2, closeIndex).trim();
          if (closeTagName === tagName) {
            openTagCount--;
            if (openTagCount === 0) {
              return {
                tagContent: xmlData.substring(startIndex, i),
                i: closeIndex
              };
            }
          }
          i = closeIndex;
        } else if (c1 === 63) {
          const closeIndex = findClosingIndex(xmlData, "?>", i + 1, "StopNode is not closed.");
          i = closeIndex;
        } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 45 && xmlData.charCodeAt(i + 3) === 45) {
          const closeIndex = findClosingIndex(xmlData, "-->", i + 3, "StopNode is not closed.");
          i = closeIndex;
        } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 91) {
          const closeIndex = findClosingIndex(xmlData, "]]>", i, "StopNode is not closed.") - 2;
          i = closeIndex;
        } else {
          const tagData = lenient ? void 0 : readTagExp(xmlData, i, false);
          if (tagData) {
            const openTagName = tagData.tagName;
            if (openTagName === tagName && tagData.tagExp[tagData.tagExp.length - 1] !== "/") {
              openTagCount++;
            }
            i = tagData.closeIndex;
          } else {
            lenient = true;
            if (nextGt < i) {
              nextGt = xmlData.indexOf(">", i);
              if (nextGt === -1) return;
            }
            const nextLt = xmlData.indexOf("<", i + 1);
            if (nextLt === -1 || nextLt > nextGt) {
              const exp = xmlData.substring(i + 1, nextGt);
              const sep2 = exp.search(/\s/);
              const name = sep2 === -1 ? exp : exp.substring(0, sep2);
              if (name === tagName && exp[exp.length - 1] !== "/") openTagCount++;
              i = nextGt;
            }
          }
        }
      }
    }
  }
  function parseValue(val, shouldParse, options) {
    if (shouldParse && typeof val === "string") {
      const newval = val.trim();
      if (newval === "true") return true;
      else if (newval === "false") return false;
      else return toNumber(val, options);
    } else {
      if (isExist(val)) {
        return val;
      } else {
        return "";
      }
    }
  }
  function transformTagName(fn, tagName, tagExp, options) {
    if (fn) {
      const newTagName = fn(tagName);
      if (tagExp === tagName) {
        tagExp = newTagName;
      }
      tagName = newTagName;
    }
    tagName = sanitizeName(tagName, options);
    return { tagName, tagExp };
  }
  function sanitizeName(name, options) {
    if (criticalProperties.includes(name)) {
      throw new Error(`[SECURITY] Invalid name: "${name}" is a reserved JavaScript keyword that could cause prototype pollution`);
    } else if (DANGEROUS_PROPERTY_NAMES.includes(name)) {
      return options.onDangerousProperty(name);
    }
    return name;
  }

  // node_modules/fast-xml-parser/src/xmlparser/node2json.js
  var METADATA_SYMBOL2 = XmlNode.getMetaDataSymbol();
  function stripAttributePrefix(attrs, prefix) {
    if (!attrs || typeof attrs !== "object") return {};
    if (!prefix) return attrs;
    const rawAttrs = {};
    for (const key in attrs) {
      if (key.startsWith(prefix)) {
        const rawName = key.substring(prefix.length);
        rawAttrs[rawName] = attrs[key];
      } else {
        rawAttrs[key] = attrs[key];
      }
    }
    return rawAttrs;
  }
  function prettify(node, options, matcher, readonlyMatcher) {
    return compress(node, options, matcher, readonlyMatcher);
  }
  function compress(arr, options, matcher, readonlyMatcher) {
    let text;
    const compressedObj = {};
    for (let i = 0; i < arr.length; i++) {
      const tagObj = arr[i];
      const property = propName(tagObj);
      if (property !== void 0 && property !== options.textNodeName) {
        const rawAttrs = stripAttributePrefix(
          tagObj[":@"] || {},
          options.attributeNamePrefix
        );
        matcher.push(property, rawAttrs);
      }
      if (property === options.textNodeName) {
        if (text === void 0) text = tagObj[property];
        else text += "" + tagObj[property];
      } else if (property === void 0) {
        continue;
      } else if (tagObj[property]) {
        let val = compress(tagObj[property], options, matcher, readonlyMatcher);
        const isLeaf = isLeafTag(val, options);
        if (Object.keys(val).length === 0 && options.alwaysCreateTextNode) {
          val[options.textNodeName] = "";
        }
        if (tagObj[":@"]) {
          assignAttributes(val, tagObj[":@"], readonlyMatcher, options);
        } else if (Object.keys(val).length === 1 && val[options.textNodeName] !== void 0 && !options.alwaysCreateTextNode) {
          val = val[options.textNodeName];
        } else if (Object.keys(val).length === 0) {
          if (options.alwaysCreateTextNode) val[options.textNodeName] = "";
          else val = "";
        }
        if (tagObj[METADATA_SYMBOL2] !== void 0 && typeof val === "object" && val !== null) {
          val[METADATA_SYMBOL2] = tagObj[METADATA_SYMBOL2];
        }
        if (compressedObj[property] !== void 0 && Object.prototype.hasOwnProperty.call(compressedObj, property)) {
          if (!Array.isArray(compressedObj[property])) {
            compressedObj[property] = [compressedObj[property]];
          }
          compressedObj[property].push(val);
        } else {
          const jPathOrMatcher = options.jPath ? readonlyMatcher.toString() : readonlyMatcher;
          if (options.isArray(property, jPathOrMatcher, isLeaf)) {
            compressedObj[property] = [val];
          } else {
            compressedObj[property] = val;
          }
        }
        if (property !== void 0 && property !== options.textNodeName) {
          matcher.pop();
        }
      }
    }
    if (typeof text === "string") {
      if (text.length > 0) compressedObj[options.textNodeName] = text;
    } else if (text !== void 0) compressedObj[options.textNodeName] = text;
    return compressedObj;
  }
  function propName(obj) {
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (key !== ":@") return key;
    }
  }
  function assignAttributes(obj, attrMap, readonlyMatcher, options) {
    if (attrMap) {
      const keys = Object.keys(attrMap);
      const len = keys.length;
      for (let i = 0; i < len; i++) {
        const atrrName = keys[i];
        const rawAttrName = atrrName.startsWith(options.attributeNamePrefix) ? atrrName.substring(options.attributeNamePrefix.length) : atrrName;
        const jPathOrMatcher = options.jPath ? readonlyMatcher.toString() + "." + rawAttrName : readonlyMatcher;
        if (options.isArray(atrrName, jPathOrMatcher, true, true)) {
          obj[atrrName] = [attrMap[atrrName]];
        } else {
          obj[atrrName] = attrMap[atrrName];
        }
      }
    }
  }
  function isLeafTag(obj, options) {
    const { textNodeName } = options;
    const propCount = Object.keys(obj).length;
    if (propCount === 0) {
      return true;
    }
    if (propCount === 1 && (obj[textNodeName] || typeof obj[textNodeName] === "boolean" || obj[textNodeName] === 0)) {
      return true;
    }
    return false;
  }

  // node_modules/fast-xml-parser/src/xmlparser/XMLParser.js
  var XMLParser = class {
    constructor(options) {
      this.externalEntities = {};
      this.options = buildOptions(options);
    }
    /**
     * Parse XML dats to JS object 
     * @param {string|Uint8Array} xmlData 
     * @param {boolean|Object} validationOption 
     */
    parse(xmlData, validationOption) {
      if (typeof xmlData !== "string" && xmlData.toString) {
        if (xmlData instanceof Uint8Array && !(typeof RBuffer !== "undefined" && RBuffer.isBuffer(xmlData))) {
          xmlData = new TextDecoder("utf-8", { ignoreBOM: true }).decode(xmlData);
        } else {
          xmlData = xmlData.toString();
        }
      } else if (typeof xmlData !== "string") {
        throw new Error("XML data is accepted in String or Bytes[] form.");
      }
      if (validationOption) {
        if (validationOption === true) validationOption = {};
        const result = validate(xmlData, validationOption);
        if (result !== true) {
          throw Error(`${result.err.msg}:${result.err.line}:${result.err.col}`);
        }
      }
      const orderedObjParser = new OrderedObjParser(this.options, this.externalEntities);
      const orderedResult = orderedObjParser.parseXml(xmlData);
      if (this.options.preserveOrder || orderedResult === void 0) return orderedResult;
      else return prettify(orderedResult, this.options, orderedObjParser.matcher, orderedObjParser.readonlyMatcher);
    }
    /**
     * Add Entity which is not by default supported by this library
     * @param {string} key 
     * @param {string} value 
     */
    addEntity(key, value) {
      if (value.indexOf("&") !== -1) {
        throw new Error("Entity value can't have '&'");
      } else if (key.indexOf("&") !== -1 || key.indexOf(";") !== -1) {
        throw new Error("An entity must be set without '&' and ';'. Eg. use '#xD' for '&#xD;'");
      } else if (value === "&") {
        throw new Error("An entity with value '&' is not permitted");
      } else {
        this.externalEntities[key] = value;
      }
    }
    /**
     * Returns a Symbol that can be used to access the metadata
     * property on a node.
     * 
     * If Symbol is not available in the environment, an ordinary property is used
     * and the name of the property is here returned.
     * 
     * The XMLMetaData property is only present when `captureMetaData`
     * is true in the options.
     */
    static getMetaDataSymbol() {
      return XmlNode.getMetaDataSymbol();
    }
  };

  // node_modules/fast-xml-parser/src/fxp.js
  var XMLValidator = {
    validate
  };

  // node_modules/lib-fints/dist/camtParser.js
  var CamtParsingError = class extends Error {
    constructor(message, cause) {
      super(message);
      __publicField(this, "cause");
      this.cause = cause;
      this.name = "CamtParsingError";
    }
  };
  var CamtParser = class {
    constructor(xmlData) {
      __publicField(this, "xmlData");
      __publicField(this, "parser");
      this.xmlData = xmlData;
      this.parser = new XMLParser({
        ignoreAttributes: false,
        attributeNamePrefix: "@",
        textNodeName: "#text",
        removeNSPrefix: true,
        parseAttributeValue: true,
        trimValues: true,
        parseTagValue: false,
        // Don't auto-parse values to preserve strings like "00001"
        processEntities: true,
        allowBooleanAttributes: false,
        numberParseOptions: {
          hex: false,
          leadingZeros: true,
          eNotation: true
        }
      });
    }
    parse() {
      try {
        const validationResult = XMLValidator.validate(this.xmlData);
        if (validationResult !== true) {
          throw new CamtParsingError(`Invalid CAMT XML structure: ${validationResult.err.msg}`);
        }
        const document = this.parser.parse(this.xmlData);
        const statements = [];
        const docObj = this.getDocumentObject(document);
        const reports = this.getReports(docObj);
        if (!reports || reports.length === 0) {
          return statements;
        }
        for (let i = 0; i < reports.length; i++) {
          try {
            const statement = this.parseReport(reports[i], i + 1);
            if (statement) {
              statements.push(statement);
            }
          } catch (error) {
            throw new CamtParsingError(`Failed to parse CAMT report ${i + 1}: ${error instanceof Error ? error.message : "Unknown error"}`, error instanceof Error ? error : void 0);
          }
        }
        return statements;
      } catch (error) {
        if (error instanceof CamtParsingError) {
          throw error;
        }
        throw new CamtParsingError(`Failed to parse CAMT document: ${error instanceof Error ? error.message : "Unknown error"}`, error instanceof Error ? error : void 0);
      }
    }
    getDocumentObject(document) {
      if (document.Document) {
        return document.Document;
      }
      if (document.camt) {
        return document.camt;
      }
      for (const key in document) {
        if (document[key] && typeof document[key] === "object" && document[key]?.BkToCstmrAcctRpt) {
          return document[key];
        }
      }
      throw new CamtParsingError("No valid CAMT document structure found");
    }
    getReports(docObj) {
      const bkToCstmrAcctRpt = docObj.BkToCstmrAcctRpt;
      if (!bkToCstmrAcctRpt) {
        throw new CamtParsingError("No BkToCstmrAcctRpt element found in CAMT document");
      }
      const rpt = bkToCstmrAcctRpt.Rpt;
      if (!rpt) {
        return [];
      }
      return Array.isArray(rpt) ? rpt : [rpt];
    }
    parseReport(report, reportNumber) {
      try {
        const account = this.getValueFromPath(report, "Acct.Id.IBAN");
        const number = this.getValueFromPath(report, "Id");
        const transactionReference = this.getValueFromPath(report, "ElctrncSeqNb");
        const balances = this.parseBalances(report, reportNumber);
        let openingBalance = balances.openingBalance;
        let closingBalance = balances.closingBalance;
        if (!openingBalance && !closingBalance) {
          if (balances.availableBalance) {
            closingBalance = balances.availableBalance;
          } else {
            throw new CamtParsingError(`No balance information found in CAMT report ${reportNumber}`);
          }
        }
        if (!openingBalance && closingBalance) {
          openingBalance = {
            date: closingBalance.date,
            currency: closingBalance.currency,
            value: 0
          };
        }
        if (!closingBalance && openingBalance) {
          closingBalance = openingBalance;
        }
        const transactions = this.parseTransactions(report, reportNumber);
        if (!openingBalance || !closingBalance) {
          throw new CamtParsingError(`Unable to determine required balances for CAMT report ${reportNumber}`);
        }
        return {
          account,
          number,
          transactionReference,
          openingBalance,
          closingBalance,
          availableBalance: balances.availableBalance,
          transactions
        };
      } catch (error) {
        if (error instanceof CamtParsingError) {
          throw error;
        }
        throw new CamtParsingError(`Failed to parse report ${reportNumber} content: ${error instanceof Error ? error.message : "Unknown error"}`, error instanceof Error ? error : void 0);
      }
    }
    getValueFromPath(obj, path) {
      const pathParts = path.split(".");
      let current = obj;
      for (const part of pathParts) {
        if (current && typeof current === "object" && current !== null && part in current) {
          current = current[part];
        } else {
          return void 0;
        }
      }
      if (typeof current === "string" || typeof current === "number") {
        return String(current);
      }
      if (Array.isArray(current)) {
        return String(current.join("\n"));
      }
      if (current && typeof current === "object" && current !== null && "#text" in current) {
        return String(current["#text"]);
      }
      return void 0;
    }
    parseBalances(report, reportNumber) {
      try {
        let openingBalance;
        let closingBalance;
        let availableBalance;
        const balances = report.Bal;
        if (!balances) {
          return { openingBalance, closingBalance, availableBalance };
        }
        const balanceArray = Array.isArray(balances) ? balances : [balances];
        for (const balanceObj of balanceArray) {
          const typeCode = this.getValueFromPath(balanceObj, "Tp.CdOrPrtry.Cd");
          let currency = "EUR";
          if (balanceObj.Amt && typeof balanceObj.Amt === "object" && "@Ccy" in balanceObj.Amt) {
            currency = balanceObj.Amt["@Ccy"] || "EUR";
          }
          const value = parseFloat(this.getValueFromPath(balanceObj, "Amt") || "0");
          const creditDebitInd = this.getValueFromPath(balanceObj, "CdtDbtInd");
          const finalValue = creditDebitInd === "DBIT" ? -value : value;
          const dateStr = this.getValueFromPath(balanceObj, "Dt.Dt") || this.getValueFromPath(balanceObj, "Dt");
          const date = dateStr ? this.parseDate(dateStr) : /* @__PURE__ */ new Date();
          const balance = {
            date,
            currency,
            value: finalValue
          };
          switch (typeCode) {
            case "PRCD":
            // Previous closing date
            case "OPBD":
            // Opening booked
            case "OPAV":
              openingBalance = balance;
              break;
            case "CLBD":
            // Closing booked
            case "CLAV":
              closingBalance = balance;
              break;
            case "ITBD":
            // Interim booked
            case "ITAV":
            // Interim available
            case "FWAV":
            // Forward available
            case "BOOK":
              if (!availableBalance) {
                availableBalance = balance;
              }
              if (!closingBalance && (typeCode === "BOOK" || typeCode === "ITBD")) {
                closingBalance = balance;
              }
              break;
            default:
              if (!closingBalance) {
                closingBalance = balance;
              }
              break;
          }
        }
        return { openingBalance, closingBalance, availableBalance };
      } catch (error) {
        throw new CamtParsingError(`Failed to parse balances in report ${reportNumber}: ${error instanceof Error ? error.message : "Unknown error"}`, error instanceof Error ? error : void 0);
      }
    }
    parseTransactions(report, reportNumber) {
      const transactions = [];
      const entries = report.Ntry;
      if (!entries) {
        return transactions;
      }
      const entryArray = Array.isArray(entries) ? entries : [entries];
      for (let i = 0; i < entryArray.length; i++) {
        try {
          const transaction = this.parseTransaction(entryArray[i]);
          if (transaction) {
            transactions.push(transaction);
          }
        } catch (error) {
          throw new CamtParsingError(`Failed to parse transaction ${i + 1} in report ${reportNumber}: ${error instanceof Error ? error.message : "Unknown error"}`, error instanceof Error ? error : void 0);
        }
      }
      return transactions;
    }
    parseTransaction(entry) {
      try {
        const amountValue = parseFloat(this.getValueFromPath(entry, "Amt") || "0");
        const creditDebitInd = this.getValueFromPath(entry, "CdtDbtInd");
        const isDebit = creditDebitInd === "DBIT";
        const amount = isDebit ? -amountValue : amountValue;
        const bookingDate = this.getValueFromPath(entry, "BookgDt.DtTm") || this.getValueFromPath(entry, "BookgDt.Dt") || this.getValueFromPath(entry, "BookgDt");
        const valueDate = this.getValueFromPath(entry, "ValDt.DtTm") || this.getValueFromPath(entry, "ValDt.Dt") || this.getValueFromPath(entry, "ValDt");
        const entryDate = bookingDate ? this.parseDate(bookingDate) : /* @__PURE__ */ new Date();
        const parsedValueDate = valueDate ? this.parseDate(valueDate) : entryDate;
        const accountServicerRef = this.getValueFromPath(entry, "AcctSvcrRef") || "";
        const endToEndId = this.getValueFromPath(entry, "NtryDtls.TxDtls.Refs.EndToEndId") || "";
        const mandateId = this.getValueFromPath(entry, "NtryDtls.TxDtls.Refs.MndtId") || "";
        const additionalEntryInfo = this.getValueFromPath(entry, "AddtlNtryInf") || "";
        const remittanceInfo = this.getValueFromPath(entry, "NtryDtls.TxDtls.RmtInf.Ustrd") || "";
        let remoteName = "";
        let remoteIBAN = "";
        let remoteBankId = "";
        const txDtls = entry.NtryDtls?.TxDtls;
        if (txDtls) {
          if (isDebit) {
            remoteName = this.extractPartyName(txDtls, "RltdPties.Cdtr");
            remoteIBAN = this.getValueFromPath(txDtls, "RltdPties.CdtrAcct.Id.IBAN") || "";
            remoteBankId = this.extractBankId(txDtls, "RltdAgts.CdtrAgt.FinInstnId");
          } else {
            remoteName = this.extractPartyName(txDtls, "RltdPties.Dbtr");
            remoteIBAN = this.getValueFromPath(txDtls, "RltdPties.DbtrAcct.Id.IBAN") || "";
            remoteBankId = this.extractBankId(txDtls, "RltdAgts.DbtrAgt.FinInstnId");
          }
        }
        let bkTxCd = this.parseBankTransactionCode(entry);
        if (!bkTxCd.domainCode && !bkTxCd.familyCode && !bkTxCd.subFamilyCode && txDtls) {
          bkTxCd = this.parseBankTransactionCode(txDtls);
        }
        return {
          valueDate: parsedValueDate,
          entryDate,
          fundsCode: bkTxCd.domainCode || creditDebitInd || "",
          amount,
          transactionType: bkTxCd.familyCode || "",
          customerReference: endToEndId,
          bankReference: accountServicerRef,
          transactionCode: bkTxCd.subFamilyCode || "",
          purpose: remittanceInfo,
          remoteName,
          remoteAccountNumber: remoteIBAN,
          remoteBankId,
          e2eReference: endToEndId,
          mandateReference: mandateId,
          additionalInformation: additionalEntryInfo,
          bookingText: additionalEntryInfo
        };
      } catch (error) {
        throw new CamtParsingError(`Failed to parse transaction details: ${error instanceof Error ? error.message : "Unknown error"}`, error instanceof Error ? error : void 0);
      }
    }
    /**
     * Extract party name from various possible CAMT structures
     * Handles both direct name (<Dbtr><Nm>) and party structure (<Dbtr><Pty><Nm>)
     */
    extractPartyName(txDtls, partyPath) {
      let name = this.getValueFromPath(txDtls, `${partyPath}.Nm`);
      if (name) {
        return name;
      }
      name = this.getValueFromPath(txDtls, `${partyPath}.Pty.Nm`);
      if (name) {
        return name;
      }
      name = this.getValueFromPath(txDtls, `${partyPath}.Id.OrgId.Nm`);
      if (name) {
        return name;
      }
      name = this.getValueFromPath(txDtls, `${partyPath}.Id.PrvtId.Nm`);
      if (name) {
        return name;
      }
      name = this.getValueFromPath(txDtls, `${partyPath}.PstlAdr.AdrLine`);
      if (name) {
        return name;
      }
      name = this.getValueFromPath(txDtls, `${partyPath}.Id.OrgId.Othr.Id`);
      if (name) {
        return name;
      }
      return "";
    }
    /**
     * Extract bank identification code from various possible CAMT structures
     * Handles both BIC and BICFI elements
     */
    extractBankId(txDtls, bankPath) {
      let bankId = this.getValueFromPath(txDtls, `${bankPath}.BIC`);
      if (bankId) {
        return bankId;
      }
      bankId = this.getValueFromPath(txDtls, `${bankPath}.BICFI`);
      if (bankId) {
        return bankId;
      }
      bankId = this.getValueFromPath(txDtls, `${bankPath}.ClrSysMmbId.MmbId`);
      if (bankId) {
        return bankId;
      }
      bankId = this.getValueFromPath(txDtls, `${bankPath}.Othr.Id`);
      if (bankId) {
        return bankId;
      }
      return "";
    }
    parseDate(dateStr) {
      let processedDateStr = dateStr;
      if (/^\d{4}-\d{2}-\d{2}[+-]\d{2}:\d{2}$/.test(dateStr)) {
        processedDateStr = `${dateStr.substring(0, 10)}T00:00:00${dateStr.substring(10)}`;
      }
      const isoDate = new Date(processedDateStr);
      if (!Number.isNaN(isoDate.getTime())) {
        if (processedDateStr.includes("T") || /[-+]\d{2}:\d{2}$/.test(processedDateStr)) {
          return isoDate;
        }
      }
      if (dateStr.length === 10 && dateStr.includes("-")) {
        return /* @__PURE__ */ new Date(`${dateStr}T12:00:00`);
      }
      if (dateStr.length === 8) {
        const year = parseInt(dateStr.substring(0, 4), 10);
        const month = parseInt(dateStr.substring(4, 6), 10) - 1;
        const day = parseInt(dateStr.substring(6, 8), 10);
        return new Date(year, month, day, 12);
      }
      return new Date(dateStr);
    }
    parseBankTransactionCode(entry) {
      const bkTxCd = entry.BkTxCd;
      if (!bkTxCd) {
        return {};
      }
      const domainCode = this.getValueFromPath(bkTxCd, "Domn.Cd");
      const familyCode = this.getValueFromPath(bkTxCd, "Domn.Fmly.Cd");
      const subFamilyCode = this.getValueFromPath(bkTxCd, "Domn.Fmly.SubFmlyCd");
      return {
        domainCode,
        familyCode,
        subFamilyCode
      };
    }
  };

  // node_modules/lib-fints/dist/rawDocument.js
  function rawDocument(format, content, received = content) {
    return { format, content, bytes: RBuffer.from(received, "latin1") };
  }

  // node_modules/lib-fints/dist/interactions/statementInteractionCAMT.js
  var StatementInteractionCAMT = class extends CustomerOrderInteraction {
    constructor(account, from, to) {
      super(HKCAZ.Id, HICAZ.Id);
      __publicField(this, "account");
      __publicField(this, "from");
      __publicField(this, "to");
      this.account = account;
      this.from = from;
      this.to = to;
    }
    createSegments(init) {
      const bankAccount = init.getBankAccount(this.account);
      const version = init.getMaxSupportedTransactionVersion(HKCAZ.Id);
      if (!version) {
        throw Error(`There is no supported version for business transaction '${HKCAZ.Id}'`);
      }
      let acceptedCamtFormats = ["urn:iso:std:iso:20022:tech:xsd:camt.052.001.08"];
      const params = init.getTransactionParameters(HKCAZ.Id);
      if (params && params.supportedCamtFormats.length > 0) {
        acceptedCamtFormats = params.supportedCamtFormats.filter((format) => format.startsWith("urn:iso:std:iso:20022:tech:xsd:camt.052.001."));
      }
      const hkcaz = {
        header: { segId: HKCAZ.Id, segNr: 0, version },
        account: internationalAccount(init, bankAccount),
        acceptedCamtFormats,
        allAccounts: false,
        from: this.from,
        to: this.to
      };
      return [hkcaz];
    }
    prepareFailedResponse(response) {
      const statementResponse = response;
      statementResponse.statements ?? (statementResponse.statements = []);
      statementResponse.rawDocuments ?? (statementResponse.rawDocuments = []);
    }
    handleResponse(response, clientResponse) {
      const camtMessages = response.findAllSegments(HICAZ.Id).flatMap((segment) => segment.bookedTransactions ?? []);
      clientResponse.statements = [];
      const xmlStrings = camtMessages.map((camtMessage) => {
        const isUtf8Encoded = /<\?xml[^>]*encoding="UTF-8"[^>]*\?>/i.test(camtMessage);
        return isUtf8Encoded ? RBuffer.from(camtMessage, "latin1").toString("utf8") : camtMessage;
      });
      clientResponse.rawDocuments = xmlStrings.map((content, index) => rawDocument("camt", content, camtMessages[index]));
      if (xmlStrings.length > 0) {
        const allStatements = [];
        for (const xmlString of xmlStrings) {
          const parser = new CamtParser(xmlString);
          const statements = parser.parse();
          allStatements.push(...statements);
        }
        clientResponse.statements = allStatements;
      } else {
        clientResponse.statements = [];
      }
    }
  };

  // node_modules/lib-fints/dist/mt940parser.js
  var TokenType;
  (function(TokenType2) {
    TokenType2["Tag"] = "Tag";
    TokenType2["SubTag"] = "SubTag";
    TokenType2["PurposeTag"] = "PurposeTag";
    TokenType2["SingleAlpha"] = "SingleAlpha";
    TokenType2["StatementNumber"] = "StatementNumber";
    TokenType2["CustomerReference"] = "CustomerReference";
    TokenType2["BankReference"] = "BankReference";
    TokenType2["Date"] = "Date";
    TokenType2["ShortDate"] = "ShortDate";
    TokenType2["CreditDebit"] = "CreditDebit";
    TokenType2["Decimal"] = "Decimal";
    TokenType2["Currency"] = "Currency";
    TokenType2["TextToEndOfLine"] = "TextToEndOfLine";
    TokenType2["TextToNextSubTag"] = "TextToNextSubTag";
    TokenType2["TextToNextPurposeTag"] = "TextToNextPurposeTag";
    TokenType2["NextNonTagLine"] = "NextNonTagLine";
    TokenType2["TransactionType"] = "TransactionType";
    TokenType2["TransactionCode"] = "TransactionCode";
    TokenType2["WhiteSpace"] = "WhiteSpace";
  })(TokenType || (TokenType = {}));
  var tokens = {
    Tag: /^:\d\d[A-Z]?:/,
    SubTag: /^\?\d\d/,
    PurposeTag: /^[A-Z]{4}\+/,
    SingleAlpha: /^[A-Z]/,
    StatementNumber: /^\d+\/?\d*/,
    CustomerReference: /^[^/\r\n]+/,
    BankReference: /^\/\/([^\r\n]+)/,
    CreditDebit: /^C|D|RC|RD/,
    Date: /^\d{6}/,
    ShortDate: /^\d{4}/,
    Decimal: /^\d+,\d*/,
    Currency: /^[A-Z]{3}/,
    TextToEndOfLine: /^[^\r\n]+/,
    TextToNextSubTag: /^[^?]+/,
    TextToNextPurposeTag: /^(.*?)(?=\s[A-Z]{4}\+|$)/,
    NextNonTagLine: /^\r\n([^:][^\r\n]*)/,
    TransactionType: /^[A-Z][0-9A-Z]{3}/,
    TransactionCode: /^\d{3}/,
    WhiteSpace: /^\s+/
  };
  var Mt940Parser = class {
    constructor(input) {
      __publicField(this, "tokenizer");
      __publicField(this, "statements", []);
      __publicField(this, "currentStatement", {
        transactions: []
      });
      __publicField(this, "currentTransaction");
      this.tokenizer = new Mt940Tokenizer(input);
    }
    parse() {
      while (!this.tokenizer.isAtEnd()) {
        if (this.tokenizer.parseNextToken(TokenType.WhiteSpace, false)) {
          continue;
        }
        const tag = this.tokenizer.parseNextToken(TokenType.Tag, false);
        if (tag) {
          switch (tag) {
            case ":20:":
              this.currentStatement = {
                transactions: []
              };
              this.statements.push(this.currentStatement);
              this.currentStatement.transactionReference = this.tokenizer.parseNextToken(TokenType.TextToEndOfLine, true);
              break;
            case ":21:":
              this.currentStatement.relatedReference = this.tokenizer.parseNextToken(TokenType.TextToEndOfLine, false);
              break;
            case ":25:":
              this.currentStatement.account = this.tokenizer.parseNextToken(TokenType.TextToEndOfLine, true);
              break;
            case ":28C:":
              this.currentStatement.number = this.tokenizer.parseNextToken(TokenType.StatementNumber, true);
              break;
            case ":60F:":
              this.currentStatement.openingBalance = this.parseBalance();
              break;
            case ":62F:":
              this.currentStatement.closingBalance = this.parseBalance();
              break;
            case ":64:":
              this.currentStatement.availableBalance = this.parseBalance();
              break;
            case ":65:":
              if (!this.currentStatement.forwardBalances) {
                this.currentStatement.forwardBalances = [];
              }
              this.currentStatement.forwardBalances.push(this.parseBalance());
              break;
            case ":61:": {
              const valueDate = this.parseDate(true);
              let entryDate = valueDate;
              const entryDateString = this.tokenizer.parseNextToken(TokenType.ShortDate, false);
              if (entryDateString) {
                const valueYear = valueDate.getFullYear();
                const entryMonth = parseInt(entryDateString.substring(0, 2), 10);
                const entryDay = parseInt(entryDateString.substring(2, 4), 10);
                entryDate = [valueYear - 1, valueYear, valueYear + 1].map((year) => new Date(year, entryMonth - 1, entryDay)).reduce((nearest, candidate) => Math.abs(candidate.getTime() - valueDate.getTime()) < Math.abs(nearest.getTime() - valueDate.getTime()) ? candidate : nearest);
              } else {
                entryDate = valueDate;
              }
              const creditDebit = this.tokenizer.parseNextToken(TokenType.CreditDebit, true);
              const fundsCode = this.tokenizer.parseNextToken(TokenType.SingleAlpha, false);
              const amount = this.parseAmount(creditDebit, true);
              const transactionType = this.tokenizer.parseNextToken(TokenType.TransactionType, true);
              const customerReference = this.tokenizer.parseNextToken(TokenType.CustomerReference, true);
              const bankReference = this.tokenizer.parseNextToken(TokenType.BankReference, false);
              const additionalInformation = this.tokenizer.parseNextToken(TokenType.NextNonTagLine, false);
              this.currentTransaction = {
                valueDate,
                entryDate,
                fundsCode,
                amount,
                transactionType,
                customerReference,
                bankReference,
                additionalInformation
              };
              this.currentStatement.transactions?.push(this.currentTransaction);
              break;
            }
            case ":86:": {
              let infoToAccountOwner = this.tokenizer.parseNextToken(TokenType.TextToEndOfLine, true);
              let nextLine;
              do {
                nextLine = this.tokenizer.parseNextToken(TokenType.NextNonTagLine, false);
                if (nextLine) {
                  infoToAccountOwner += nextLine;
                }
              } while (nextLine);
              this.parseInfoToAccountOwner(infoToAccountOwner);
              break;
            }
            default:
              this.tokenizer.parseNextToken(TokenType.TextToEndOfLine, false);
              break;
          }
        } else {
          this.tokenizer.parseNextToken(TokenType.TextToEndOfLine, false);
        }
      }
      return this.statements;
    }
    parseInfoToAccountOwner(infoToAccountOwner) {
      if (!this.currentTransaction) {
        return;
      }
      const subFieldTokenizer = new Mt940Tokenizer(infoToAccountOwner);
      this.currentTransaction.transactionCode = subFieldTokenizer.parseNextToken(TokenType.TransactionCode, false);
      let subTag;
      do {
        subTag = subFieldTokenizer.parseNextToken(TokenType.SubTag, false);
        if (subTag) {
          switch (subTag) {
            case "?00":
              this.currentTransaction.bookingText = subFieldTokenizer.parseNextToken(TokenType.TextToNextSubTag, true);
              break;
            case "?10":
              this.currentTransaction.primeNotesNr = subFieldTokenizer.parseNextToken(TokenType.TextToNextSubTag, true);
              break;
            case "?20":
            case "?21":
            case "?22":
            case "?23":
            case "?24":
            case "?25":
            case "?26":
            case "?27":
            case "?28":
            case "?29":
            case "?60":
            case "?61":
            case "?62":
            case "?63": {
              if (!this.currentTransaction.purpose) {
                this.currentTransaction.purpose = "";
              }
              const purposeTag = subFieldTokenizer.parseNextToken(TokenType.PurposeTag, false);
              if (purposeTag) {
                if (this.currentTransaction.purpose) {
                  this.currentTransaction.purpose += " ";
                }
                this.currentTransaction.purpose += purposeTag;
              }
              this.currentTransaction.purpose += subFieldTokenizer.parseNextToken(TokenType.TextToNextSubTag, true);
              break;
            }
            case "?30":
              this.currentTransaction.remoteBankId = subFieldTokenizer.parseNextToken(TokenType.TextToNextSubTag, true);
              break;
            case "?31":
              this.currentTransaction.remoteAccountNumber = subFieldTokenizer.parseNextToken(TokenType.TextToNextSubTag, true);
              break;
            case "?32":
            case "?33":
              if (!this.currentTransaction.remoteName) {
                this.currentTransaction.remoteName = "";
              }
              this.currentTransaction.remoteName += subFieldTokenizer.parseNextToken(TokenType.TextToNextSubTag, true);
              break;
            case "?34":
              this.currentTransaction.textKeyExtension = subFieldTokenizer.parseNextToken(TokenType.TextToNextSubTag, true);
              break;
            default:
              subFieldTokenizer.parseNextToken(TokenType.TextToNextSubTag, false);
              break;
          }
        }
      } while (subTag);
      this.parsePurpose(this.currentTransaction);
    }
    parsePurpose(transaction) {
      const purposeTokenizer = new Mt940Tokenizer(transaction.purpose ?? "");
      do {
        const purposeTag = purposeTokenizer.parseNextToken(TokenType.PurposeTag, false);
        if (purposeTag) {
          let text = purposeTokenizer.parseNextToken(TokenType.TextToNextPurposeTag, false);
          if (!text) {
            text = purposeTokenizer.parseNextToken(TokenType.TextToEndOfLine, false);
          }
          switch (purposeTag) {
            case "EREF+":
              transaction.e2eReference = text;
              break;
            case "KREF+":
              transaction.customerReference = text;
              break;
            case "MREF+":
              transaction.mandateReference = text;
              break;
            case "CRED+":
              transaction.remoteIdentifier = text;
              break;
            case "DEBT+":
              transaction.remoteIdentifier = text;
              break;
            case "ABWA+":
              transaction.client = text;
              break;
            case "SVWZ+":
              transaction.purpose = text;
              break;
            default:
              break;
          }
        } else {
          break;
        }
        purposeTokenizer.parseNextToken(TokenType.WhiteSpace, false);
      } while (!purposeTokenizer.isAtEnd());
    }
    parseBalance() {
      const creditDebit = this.tokenizer.parseNextToken(TokenType.CreditDebit, true);
      const date = this.parseDate(true);
      const currency = this.tokenizer.parseNextToken(TokenType.Currency, true);
      const amount = this.tokenizer.parseNextToken(TokenType.Decimal, true);
      return {
        date,
        currency,
        value: parseFloat(amount.replace(",", ".")) * (creditDebit === "D" ? -1 : 1)
      };
    }
    parseDate(isMandatory = true) {
      const date = this.tokenizer.parseNextToken(TokenType.Date, isMandatory);
      const year = parseInt(date.substring(0, 2), 10) + 2e3;
      const month = parseInt(date.substring(2, 4), 10);
      const day = parseInt(date.substring(4, 6), 10);
      return new Date(year, month - 1, day);
    }
    parseAmount(creditDebit, isMandatory = true) {
      const amount = this.tokenizer.parseNextToken(TokenType.Decimal, isMandatory);
      return parseFloat(amount.replace(",", ".")) * (creditDebit === "D" || creditDebit === "RC" ? -1 : 1);
    }
  };
  var Mt940Tokenizer = class {
    constructor(input) {
      __publicField(this, "input");
      __publicField(this, "position", 0);
      __publicField(this, "lastToken", "");
      this.input = input;
    }
    parseNextToken(type, isMandatory) {
      const matched = this.match(tokens[type]);
      if (matched) {
        this.position += matched[0].length;
        this.lastToken = matched.length > 1 ? matched[1] : matched[0];
        return this.lastToken;
      }
      if (isMandatory) {
        throw new SyntaxError(`Expected ${type} token at position ${this.position}, after '${this.lastToken}'...`);
      }
      return "";
    }
    match(regExp) {
      return regExp.exec(this.input.substring(this.position));
    }
    isAtEnd() {
      return this.position >= this.input.length;
    }
  };

  // node_modules/lib-fints/dist/interactions/statementInteractionMT940.js
  var StatementInteractionMT940 = class extends CustomerOrderInteraction {
    constructor(account, from, to) {
      super(HKKAZ.Id, HIKAZ.Id);
      __publicField(this, "account");
      __publicField(this, "from");
      __publicField(this, "to");
      this.account = account;
      this.from = from;
      this.to = to;
    }
    createSegments(init) {
      const bankAccount = init.getBankAccount(this.account);
      const version = init.getMaxSupportedTransactionVersion(HKKAZ.Id);
      if (!version) {
        throw Error(`There is no supported version for business transaction '${HKKAZ.Id}'`);
      }
      const account = version <= 6 ? nationalAccount(bankAccount) : internationalAccount(init, bankAccount);
      const hkkaz = {
        header: { segId: HKKAZ.Id, segNr: 0, version },
        account,
        allAccounts: false,
        from: this.from,
        to: this.to
      };
      return [hkkaz];
    }
    prepareFailedResponse(response) {
      const statementResponse = response;
      statementResponse.statements ?? (statementResponse.statements = []);
      statementResponse.rawDocuments ?? (statementResponse.rawDocuments = []);
    }
    handleResponse(response, clientResponse) {
      const bookedTransactions = response.findAllSegments(HIKAZ.Id).map((segment) => segment.bookedTransactions).filter((booked) => !!booked).join("");
      clientResponse.statements = [];
      clientResponse.rawDocuments = bookedTransactions ? [rawDocument("mt940", bookedTransactions)] : [];
      if (bookedTransactions) {
        clientResponse.statements = new Mt940Parser(bookedTransactions).parse();
      } else {
        clientResponse.statements = [];
      }
    }
  };

  // node_modules/lib-fints/dist/client.js
  var FinTSClient = class {
    /**
     * Creates a new FinTS client
     * @param config - the configuration for the client, use the static factory methods FinTSConfig.forFirstTimeUse or FinTSConfig.fromBankingInformation to create a configuration
     */
    constructor(config) {
      __publicField(this, "config");
      __publicField(this, "currentDialog");
      this.config = config;
      if (!config) {
        throw new Error("configuration must be provided when creating a FinTSClient");
      }
      if (!(config instanceof FinTSConfig)) {
        throw new Error("configuration must be an instance of class FinTSConfig");
      }
    }
    /**
     * Selects a TAN method by its ID
     * @param tanMethodId - the ID of the TAN method to select, get the ID from FinTSClient.config.availableTanMethods
     * @returns the selected TAN method
     */
    selectTanMethod(tanMethodId) {
      return this.config.selectTanMethod(tanMethodId);
    }
    /**
     * Selects a TAN media by its name
     * @param tanMediaName - the name of the TAN media to select corresponding to a name in TanMethod.activeTanMedia
     */
    selectTanMedia(tanMediaName) {
      this.config.selectTanMedia(tanMediaName);
    }
    /**
     * Checks if the bank supports fetching the TAN media names (HKTAB)
     * @returns true if the bank supports fetching the TAN media names
     */
    canGetTanMedia() {
      return this.config.isTransactionSupported(HKTAB.Id);
    }
    /**
     * Fetches the names of the user's active TAN media (HKTAB), such as the device a pushTAN
     * app runs on, so that one can be chosen with selectTanMedia(). Check canGetTanMedia() first.
     *
     * The dialog's initialisation refers to HKTAB in its HKTAN instead of to HKIDN, as FinTS
     * PIN/TAN chapter B.4.3.1 prescribes for PIN/TAN management orders, and the bank ignores
     * the TAN media name there. This works before the client knows a TAN media name, which a
     * TAN method that requires one would otherwise need for the dialog initialisation.
     * @returns the TAN media response, with the names in tanMediaList
     */
    async getTanMedia() {
      return await this.startCustomerOrderInteraction(new TanMediaInteraction(), HKTAB.Id);
    }
    /**
     * Synchronizes information with the bank, updating config.bankingInformation
     * @returns the synchronization response
     */
    async synchronize() {
      this.currentDialog = new Dialog(this.config, true);
      const responses = await this.currentDialog.start();
      return withDialogError(responses.get(HKIDN.Id), responses, [HKSPA.Id]);
    }
    /**
     * Continues the synchronization transaction when a TAN is required
     * @param tanReference The TAN reference provided in the first call's response
     * @param tan The TAN entered by the user, can be omitted if a decoupled TAN method is used
     * @returns the synchronization response
     */
    async synchronizeWithTan(tanReference, tan) {
      return await this.continueCustomerInteractionWithTan([HKIDN.Id], tanReference, tan);
    }
    /**
     * Checks if the bank supports fetching an account balance in general or for the given account number when provided
     * @param account when the account number is provided, checks if the account supports fetching the balance
     * @returns true if the bank (and account) supports fetching the account balance
     */
    canGetAccountBalance(account) {
      return account ? this.config.isAccountTransactionSupported(account, HKSAL.Id) : this.config.isTransactionSupported(HKSAL.Id);
    }
    /**
     * Fetches the account balance for the given account number
     * @param account - the account number to fetch the balance for, must be an account available in the config.baningInformation.UPD.accounts
     * @returns the account balance response
     */
    async getAccountBalance(account) {
      const response = await this.startCustomerOrderInteraction(new BalanceInteraction(account));
      return response;
    }
    /**
     * Continues the account balance fetching when a TAN is required
     * @param tanReference The TAN reference provided in the first call's response
     * @param tan The TAN entered by the user, can be omitted if a decoupled TAN method is used
     * @returns the account balance response
     */
    async getAccountBalanceWithTan(tanReference, tan) {
      return await this.continueCustomerInteractionWithTan([HKSAL.Id], tanReference, tan);
    }
    /**
     * Checks if the bank supports fetching account statements in general or for the given account number when provided
     * @param account when the account number is provided, checks if the account supports fetching of statements
     * @returns true if the bank (and account) supports fetching account statements
     */
    canGetAccountStatements(account) {
      if (account) {
        return this.config.isAccountTransactionSupported(account, HKCAZ.Id) || this.config.isAccountTransactionSupported(account, HKKAZ.Id);
      } else {
        return this.config.isTransactionSupported(HKCAZ.Id) || this.config.isTransactionSupported(HKKAZ.Id);
      }
    }
    /**
     * Fetches the account statements for the given account number
     * @param account - the account number to fetch the statements for, must be an account available in the config.baningInformation.UPD.accounts
     * @param from - an optional start date of the period to fetch the statements for
     * @param to - an optional end date of the period to fetch the statements for
     * @param preferCamt - whether to prefer CAMT format over MT940 when both are supported (default: true)
     * @returns an account statements response containing an array of statements
     */
    async getAccountStatements(account, from, to, preferCamt = true) {
      const camtSupported = this.config.isAccountTransactionSupported(account, "HKCAZ");
      const mt940Supported = this.config.isAccountTransactionSupported(account, "HKKAZ");
      if (!camtSupported && !mt940Supported) {
        throw Error(`Account ${describeAccount(account)} does not support account statements`);
      }
      const useCAMT = preferCamt && camtSupported || !mt940Supported && camtSupported;
      if (useCAMT) {
        return await this.startCustomerOrderInteraction(new StatementInteractionCAMT(account, from, to));
      } else {
        return await this.startCustomerOrderInteraction(new StatementInteractionMT940(account, from, to));
      }
    }
    /**
     * Continues the account statements fetching when a TAN is required
     * @param tanReference The TAN reference provided in the first call's response
     * @param tan The TAN entered by the user, can be omitted if a decoupled TAN method is used
     * @returns an account statements response containing an array of statements
     */
    async getAccountStatementsWithTan(tanReference, tan) {
      return await this.continueCustomerInteractionWithTan([HKCAZ.Id, HKKAZ.Id], tanReference, tan);
    }
    /**
     * Checks if the bank supports fetching portfolio information in general or for the given account number when provided
     * @param account when the account number is provided, checks if the account supports fetching of portfolio information
     * @returns true if the bank (and account) supports fetching portfolio information
     */
    canGetPortfolio(account) {
      return account ? this.config.isAccountTransactionSupported(account, HKWPD.Id) : this.config.isTransactionSupported(HKWPD.Id);
    }
    /**
     * Fetches the portfolio information for the given depot account number
     * @param account - the depot account number to fetch the portfolio for, must be an account available in the config.bankingInformation.UPD.accounts
     * @param currency - optional currency filter for the portfolio statement
     * @param priceQuality - optional price quality filter ('1' for real-time, '2' for delayed)
     * @param maxEntries - optional maximum number of entries to retrieve
     * @returns a portfolio response containing holdings and total value
     */
    async getPortfolio(account, currency, priceQuality, maxEntries) {
      return await this.startCustomerOrderInteraction(new PortfolioInteraction(account, currency, priceQuality, maxEntries));
    }
    /**
         * Continues the portfolio fetching when a TAN is required
         * @param tanReference The TAN reference provided in the first call's response
    
         * @param tan The TAN entered by the user, can be omitted if a decoupled TAN method is used
         * @returns a portfolio response containing holdings and total value
         */
    async getPortfolioWithTan(tanReference, tan) {
      return await this.continueCustomerInteractionWithTan([HKWPD.Id], tanReference, tan);
    }
    /**
     * Checks if the bank supports fetching credit card statements in general or for the given account number
     * @param account when the account number is provided, checks if the account supports fetching of statements
     * @returns true if the bank (and account) supports fetching credit card statements
     */
    canGetCreditCardStatements(account) {
      return account ? this.config.isAccountTransactionSupported(account, HKKKU.Id) || this.config.isAccountTransactionSupported(account, DKKKU.Id) : this.config.isTransactionSupported(HKKKU.Id) || this.config.isTransactionSupported(DKKKU.Id);
    }
    /**
     * Fetches the credit card statements for the given account number
     * @param account - the account number to fetch the statements for, must be a credit card account available
     * in the config.baningInformation.UPD.accounts
     * @param from - an optional start date of the period to fetch the statements for
     * @param to - an optional end date of the period to fetch the statements for
     * @returns an account statements response containing an array of statements
     */
    async getCreditCardStatements(account, from, to) {
      if (this.config.isAccountTransactionSupported(account, HKKKU.Id)) {
        return await this.startCustomerOrderInteraction(new CreditCardStatementInteractionHKKKU(account, from, to));
      }
      return await this.startCustomerOrderInteraction(new CreditCardStatementInteraction(account, from));
    }
    /**
     * Continues the credit card statements fetching when a TAN is required
     * @param tanReference The TAN reference provided in the first call's response
     * @param tan The TAN entered by the user, can be omitted if a decoupled TAN method is used
     * @returns a credit card statements response containing an array of statements
     */
    async getCreditCardStatementsWithTan(tanReference, tan) {
      return await this.continueCustomerInteractionWithTan([HKKKU.Id, DKKKU.Id], tanReference, tan);
    }
    /**
     * Checks if the bank supports fetching electronic account statements in general or for the given account number
     * @param account when the account number is provided, checks if the account supports fetching of electronic statements
     * @returns true if the bank (and account) supports fetching electronic account statements
     */
    canGetElectronicStatements(account) {
      return account ? this.config.isAccountTransactionSupported(account, HKEKA.Id) : this.config.isTransactionSupported(HKEKA.Id);
    }
    /**
     * Fetches an electronic account statement (Elektronischer Kontoauszug) for the given account number
     *
     * This returns the statement document the bank files in the customer's electronic mailbox,
     * usually a PDF, not a list of transactions. The bank hands out one statement per call and
     * announces a waiting successor in `nextOffset`; pass that value back in `options.offset` to
     * fetch the next one. Banks that set `receiptRequired` in their HIEKAS parameters keep
     * offering a statement until it has been acknowledged with its receipt.
     *
     * @param account - the account number to fetch the statement for, must be an account available in the config.bankingInformation.upd.accounts
     * @param options - optional format, statement number and year, entry limit and offset
     * @returns a response containing the statement documents and the offset of a waiting successor
     */
    async getElectronicStatements(account, options) {
      return await this.startCustomerOrderInteraction(new ElectronicStatementInteraction(account, options));
    }
    /**
     * Continues the electronic account statement fetching when a TAN is required
     * @param tanReference The TAN reference provided in the first call's response
     * @param tan The TAN entered by the user, can be omitted if a decoupled TAN method is used
     * @returns a response containing the statement documents
     */
    async getElectronicStatementsWithTan(tanReference, tan) {
      return await this.continueCustomerInteractionWithTan([HKEKA.Id], tanReference, tan);
    }
    /**
     * @param initTanReference the order a PIN/TAN management dialog's initialisation refers
     * to in its HKTAN (see Dialog.initTanReference)
     */
    async startCustomerOrderInteraction(interaction, initTanReference) {
      this.currentDialog = new Dialog(this.config, false);
      this.currentDialog.initTanReference = initTanReference;
      this.currentDialog.addCustomerInteraction(interaction);
      const responses = await this.currentDialog.start();
      const response = responses.get(interaction.segId);
      if (response) {
        return withDialogError(response, responses);
      } else {
        const lastResponse = [...responses.values()].at(-1);
        if (lastResponse) {
          return withDialogError(lastResponse, responses);
        } else {
          throw new Error(`No response received for customer interaction with segment ID '${interaction.segId}'`);
        }
      }
    }
    async continueCustomerInteractionWithTan(segIds, tanReference, tan) {
      if (!this.currentDialog) {
        throw new Error("no customer dialog was started which can continue");
      }
      const responses = await this.currentDialog.continue(tanReference, tan);
      for (const segId of segIds) {
        const response = responses.get(segId);
        if (response) {
          return withDialogError(response, responses);
        }
      }
      const lastResponse = [...responses.values()].at(-1);
      if (lastResponse) {
        return withDialogError(lastResponse, responses);
      } else {
        throw new Error(`No response received for customer interaction with segment IDs '${segIds.join(", ")}'`);
      }
    }
  };
  function withDialogError(response, responses, optionalSegIds = []) {
    if (!response.success) {
      return response;
    }
    let result = response;
    for (const [segId, other] of responses) {
      if (segId === HKEND.Id || other.success) {
        continue;
      }
      if (optionalSegIds.includes(segId)) {
        result = { ...result, bankAnswers: [...result.bankAnswers, ...other.bankAnswers] };
        continue;
      }
      return {
        ...result,
        success: false,
        bankAnswers: [...result.bankAnswers, ...other.bankAnswers],
        error: other.error
      };
    }
    return result;
  }

  // node_modules/lib-fints/dist/index.js
  registerSegments();
  return __toCommonJS(eintrag_exports);
})();
