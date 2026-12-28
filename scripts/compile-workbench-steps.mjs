import ts from "typescript";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";

// These are pure, conditional page views. Keep the workflow hooks, refs,
// edits and callbacks in PackingApp across navigation, including a pending
// or failed download. Only the Pages browser build gets separate views.
// No secondary source copy or list of hundreds of props to keep in sync.
const groups = new Map([[3,"cargo"],[5,"rules"],[6,"rules"],[7,"results"]]);
const file = "packing-app.tsx";

export function splitWorkbenchSteps(source) {
  // Bind just this file. No module resolution, reading user code from other
  // directories or printing JSX through a second transpiler.
  const options={noResolve:true,noLib:true,types:[],target:ts.ScriptTarget.Latest,jsx:ts.JsxEmit.Preserve};
  const tree=ts.createSourceFile(file,source,options.target,true);
  const host=ts.createCompilerHost(options);
  host.getSourceFile=name=>name===file ? tree : undefined;
  const program=ts.createProgram([file],options,host);
  const checker=program.getTypeChecker();
  const app=tree.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==="PackingApp");
  if (!app || program.getSyntacticDiagnostics(tree).length) throw Error("Invalid workbench source");

  const pages=new Map(),edits=[],wrappers=[];
  const imports=tree.statements.filter(node=>ts.isImportDeclaration(node)&&node.importClause);
  const inside=(node,scope)=>node.pos>=scope.pos && node.end<=scope.end;

  function extract(step,section) {
    if(step==="tools"){
      if(!ts.isJsxSelfClosingElement(section)||section.tagName.getText(tree)!=="WorkflowTools"||pages.has(step))
        throw Error("Review lazy workbench tools");
    } else if (!ts.isJsxElement(section) || section.openingElement.tagName.getText(tree)!=="section" ||
        !section.openingElement.attributes.properties.some(a=>ts.isJsxAttribute(a)&&a.name.text==="className"&&a.initializer?.text==="wizard-page") ||
        pages.has(step)) throw Error("Review lazy workbench step "+step);

    const captures=new Set(),neededImports=new Set();
    function visit(node) {
      if (node.kind===ts.SyntaxKind.ThisKeyword || node.kind===ts.SyntaxKind.SuperKeyword ||
          ts.isIdentifier(node)&&node.text==="arguments" ||
          ts.isCallExpression(node)&&/^use[A-Z]/.test(node.expression.getText(tree))) {
        throw Error("Keep component state outside workbench step "+step);
      }
      if (ts.isIdentifier(node)) {
        const symbol=ts.isShorthandPropertyAssignment(node.parent)&&node.parent.name===node
          ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
        for (const declaration of symbol?.declarations??[]) {
          if (declaration.getSourceFile()!==tree || inside(declaration,section)) continue;
          const statement=imports.find(value=>inside(declaration,value));
          if (statement) neededImports.add(statement);
          else if (symbol.flags & ts.SymbolFlags.Value) {
            if (ts.isVariableDeclaration(declaration)||ts.isBindingElement(declaration)) {
              let list=declaration.parent;
              while (!ts.isVariableDeclarationList(list)&&list.parent) list=list.parent;
              if (!(list.flags&ts.NodeFlags.Const)) throw Error("Mutable capture in step "+step+": "+node.text);
            }
            captures.add(node.text);
          }
        }
      }
      ts.forEachChild(node,visit);
    }
    visit(section);
    // Both ends use exactly the same list, in the same order. Build the
    // snapshot only in the original conditional branch, on every render.
    const vars=[...captures].join(",");
    const component=step==="tools"?"WorkbenchPageTools":"WorkbenchPage"+step;
    const page=imports.filter(node=>neededImports.has(node)).map(node=>node.getText(tree)).join("\n")+
      "\nexport default function "+component+"({bindings}) {\n"+
      "const ["+vars+"]=bindings;\nreturn ("+section.getText(tree)+");\n}\n";
    pages.set(step,page);
    wrappers.push('const '+component+'=deferredPanel(()=>import(/* webpackChunkName: "workbench-step-'+
      (step==="tools"?"tools":groups.get(step))+'" */ "./packing-app.tsx?step='+step+'").then(module=>module.default));');
    edits.push([section.getStart(tree),section.end,"<"+component+" bindings={["+vars+"]} />"]);
  }

  function find(node) {
    // Keep the containing section, status and back button mounted, including
    // during chunk failures. Callback bindings refresh with every order edit.
    if (ts.isJsxSelfClosingElement(node)&&node.tagName.getText(tree)==="WorkflowTools") {
      extract("tools",node); return;
    }
    if (ts.isJsxExpression(node.parent)&&ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.AmpersandAmpersandToken&&
        ts.isBinaryExpression(node.left)&&node.left.operatorToken.kind===ts.SyntaxKind.EqualsEqualsEqualsToken&&
        ts.isIdentifier(node.left.left)&&node.left.left.text==="workflowStep"&&ts.isNumericLiteral(node.left.right)) {
      const step=Number(node.left.right.text);
      if (groups.has(step)&&ts.isJsxElement(node.right)) { extract(step,node.right);return; }
    }
    ts.forEachChild(node,find);
  }
  find(app);
  if ([...groups.keys()].some(step=>!pages.has(step))) throw Error("Review workbench workflow boundaries");
  for (const [start,end,view] of edits.reverse()) source=source.slice(0,start)+view+source.slice(end);
  return {entry:source+"\n"+wrappers.join("\n")+"\n",pages};
}

export async function compileWorkbenchSteps(directory) {
  const source=await readFile(join("components",file),"utf8");
  const {entry,pages}=splitWorkbenchSteps(source);
  if(!pages.has("tools"))throw Error("Missing workbench tool boundary");
  await writeFile(join(directory,file),entry);
  for (const [step,page] of pages) await writeFile(join(directory,"workbench-step-"+step+".tsx"),page);
}
