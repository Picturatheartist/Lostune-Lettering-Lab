// @ts-check
import {valid} from './validation.mjs';
/** @typedef {import('./types.ts').DesignDocument} DesignDocument */
/** @param {DesignDocument} d @param {string} name */
export function pack(d,name){if(!valid(d))throw Error('Invalid document');return {format:/** @type {const} */('lostune-project'),version:/** @type {const} */(1),name,document:d}}
/** @param {unknown} input @returns {DesignDocument} */
export function unpack(input){
 const d=/** @type {{format?:unknown,version?:unknown,document?:unknown}|null|undefined} */(input);
 if(d?.format!==undefined&&(d.format!=='lostune-project'||d.version!==1))throw Error('Invalid or unsupported document');
 const v=d?.format==='lostune-project'?d.document:input;
 if(!valid(v))throw Error('Invalid or unsupported document');
 return /** @type {DesignDocument} */(v);
}
