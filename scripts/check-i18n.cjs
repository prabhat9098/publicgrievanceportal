/* Detect untranslated literal JSX <T>...</T> and tr()/trStatic() calls. */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const src = path.resolve(__dirname, '../apps/web/src');
const source = file => ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const dictionaries = ['i18n.tsx', 'translations-extra.ts', 'translations-added.ts'];
const translations = new Set();
for(const file of dictionaries){
 const ast=source(path.join(src,file));
 const visit=node=>{
  if(ts.isPropertyAssignment(node)&&ts.isStringLiteral(node.name))translations.add(node.name.text);
  ts.forEachChild(node,visit);
 };
 visit(ast);
}
const codeTokens = new Set(['a','eoffice','EO-2026-0021','RS','AM','NP','⌘ K','EN']);
let errors=0;
for(const folder of ['pages','components']){
 for(const file of fs.readdirSync(path.join(src,folder)).filter(x=>x.endsWith('.tsx'))){
  const ast=source(path.join(src,folder,file));
  const visit=node=>{
   let value;
   if(ts.isCallExpression(node)&&['tr','trStatic'].includes(node.expression.getText(ast))&&node.arguments[0]&&ts.isStringLiteral(node.arguments[0]))value=node.arguments[0].text;
   if(ts.isJsxElement(node)&&node.openingElement.tagName.getText(ast)==='T')value=node.children.filter(ts.isJsxText).map(n=>n.getText(ast)).join('').trim()||value;
   if(value && /[A-Za-z]/.test(value)&&!translations.has(value)&&!codeTokens.has(value)){
    const line=ast.getLineAndCharacterOfPosition(node.getStart(ast)).line+1;
    console.error(`${folder}/${file}:${line}: missing static translation: ${JSON.stringify(value)}`);
    errors++;
   }
   if(ts.isJsxElement(node)&&node.openingElement.tagName.getText(ast)==='option'){
    const labeled=node.children.some(child=>ts.isJsxElement(child)&&child.openingElement.tagName.getText(ast)==='T'||ts.isJsxExpression(child)&&!!child.expression&&/\btr\(/.test(child.expression.getText(ast)));
    const hasValue=node.openingElement.attributes.properties.some(attribute=>attribute.name?.text==='value');
    if(labeled&&!hasValue){const line=ast.getLineAndCharacterOfPosition(node.getStart(ast)).line+1;console.error(`${folder}/${file}:${line}: translated option must have stable value=`);errors++;}
   }
   ts.forEachChild(node,visit);
  };visit(ast);
 }
}
console.log(`Translation dictionary keys: ${translations.size}. Static i18n issues: ${errors}. Dynamic user-generated data and runtime error messages require manual QA.`);
process.exit(errors?1:0);
