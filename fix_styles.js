const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(function(file) {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) { 
      results = results.concat(walk(file));
    } else { 
      if (file.endsWith('.tsx')) {
        results.push(file);
      }
    }
  });
  return results;
}

const files = walk(path.join(__dirname, 'src'));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  let changed = false;

  // Replace background: "hsl(222, 47%, X%)" logic with appending bg-card to className
  const bgRegex = /className="([^"]+)"\s*style=\{\{\s*background:\s*"hsl\([^)]+\)"\s*\}\}/g;
  content = content.replace(bgRegex, (match, classNames) => {
    changed = true;
    if (!classNames.includes('bg-card')) {
      return `className="${classNames} bg-card"`;
    }
    return `className="${classNames}"`;
  });

  const bgRegex2 = /className=\{`([^`]+)`\}\s*style=\{\{\s*background:\s*"hsl\([^)]+\)"\s*\}\}/g;
  content = content.replace(bgRegex2, (match, classNames) => {
    changed = true;
    if (!classNames.includes('bg-card')) {
      return `className={\`${classNames} bg-card\`}`;
    }
    return `className={\`${classNames}\`}`;
  });

  // Recharts fix
  if (content.includes('fill: "var(--muted-foreground)"')) {
    content = content.replace(/fill:\s*"var\(--muted-foreground\)"/g, 'fill: "hsl(var(--muted-foreground))"');
    changed = true;
  }

  // Some components have background: "rgba(...)" logic.
  const rgbaRegex = /className="([^"]+)"\s*style=\{\{\s*background:\s*"rgba\([^)]+\)"\s*\}\}/g;
  content = content.replace(rgbaRegex, (match, classNames) => {
    changed = true;
    let newBg = '';
    if (match.includes('59,130,246')) newBg = ' bg-blue-500/10';
    if (match.includes('147,51,234')) newBg = ' bg-purple-500/10';
    if (!classNames.includes(newBg.trim())) {
      return `className="${classNames}${newBg}"`;
    }
    return `className="${classNames}"`;
  });

  if (changed) {
    fs.writeFileSync(file, content, 'utf8');
    console.log('Updated:', file);
  }
});
