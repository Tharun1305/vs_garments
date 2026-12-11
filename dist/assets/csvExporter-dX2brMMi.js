function p(c,r,i){const o=t=>{if(t==null)return"";const n=String(t);return n.includes(",")||n.includes('"')||n.includes(`
`)?`"${n.replace(/"/g,'""')}"`:n},d=[r.map(o).join(","),...i.map(t=>t.map(o).join(","))],l="\uFEFF",u=new Blob([l+d.join(`\r
`)],{type:"text/csv;charset=utf-8;"}),s=URL.createObjectURL(u),e=document.createElement("a");e.href=s,e.setAttribute("download",c.endsWith(".csv")?c:`${c}.csv`),document.body.appendChild(e),e.click(),document.body.removeChild(e),URL.revokeObjectURL(s)}export{p as e};
