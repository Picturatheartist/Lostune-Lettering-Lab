// @ts-check
/** Bounded JSON snapshot history, independent of the editor and persistence.
 * @template {object} T
 */
export class SnapshotHistory {
 /** @type {string[]} */
 #past=[];
 /** @type {string[]} */
 #future=[];
 /** @param {T} document */
 capture(document){
  this.#past.push(JSON.stringify(document));
  if(this.#past.length>100)this.#past.shift();
  this.#future.length=0;
 }
 /** @param {T} current @returns {T|undefined} */
 undo(current){return this.#transfer(this.#past,this.#future,current)}
 /** @param {T} current @returns {T|undefined} */
 redo(current){return this.#transfer(this.#future,this.#past,current)}
 clear(){this.#past.length=0;this.#future.length=0}
 /** @param {string[]} from @param {string[]} to @param {T} current @returns {T|undefined} */
 #transfer(from,to,current){
  if(!from.length)return undefined;
  const next=/** @type {T} */(JSON.parse(from[from.length-1]));
  to.push(JSON.stringify(current));
  from.pop();
  return next;
 }
}
