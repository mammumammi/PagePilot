const renderMarkdown = (() => {
  function inline(parent, text, depth = 0) {
    if (depth >= 4) { parent.append(text); return; }
    const tokens = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/gi;
    let end = 0;
    for (const token of text.matchAll(tokens)) {
      parent.append(text.slice(end, token.index));
      end = token.index + token[0].length;
      const [, code, bold, emphasis, label, href] = token;
      const node = document.createElement(code ? 'code' : bold ? 'strong' : emphasis ? 'em' : 'a');
      if (href) {
        let url;
        try { url = new URL(href); } catch { /* Render invalid links as text. */ }
        if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
          parent.append(token[0]);
          continue;
        }
        node.href = url.href;
        node.target = '_blank';
        node.rel = 'noopener noreferrer';
      }
      if (code || label) node.textContent = code || label;
      else inline(node, bold || emphasis, depth + 1);
      parent.append(node);
    }
    parent.append(text.slice(end));
  }
  return (parent, text) => {
    let list;
    let code;
    let paragraph;
    for (const line of text.slice(0, 24000).split(/\r?\n/)) {
      if (/^\s*```/.test(line)) {
        if (code) code = undefined;
        else {
          const pre = document.createElement('pre');
          code = document.createElement('code');
          pre.append(code);
          parent.append(pre);
        }
        list = paragraph = undefined;
        continue;
      }
      if (code) { code.append(line + '\n'); continue; }
      const item = line.match(/^\s*([-+*]|\d+\.)\s+(.+)$/);
      const heading = line.match(/^(#{1,6})\s+(.+)$/);
      if (item) {
        const type = /^\d/.test(item[1]) ? 'ol' : 'ul';
        if (list?.localName !== type) {
          list = document.createElement(type);
          if (type === 'ol' && item[1] !== '1.') list.start = parseInt(item[1], 10);
          parent.append(list);
        }
        const li = document.createElement('li');
        inline(li, item[2]);
        list.append(li);
        paragraph = undefined;
      } else {
        list = undefined;
        if (heading) {
          const title = document.createElement('h' + Math.min(6, heading[1].length + 1));
          inline(title, heading[2]);
          parent.append(title);
          paragraph = undefined;
        } else if (line.trim()) {
          if (!paragraph) { paragraph = document.createElement('p'); parent.append(paragraph); }
          else paragraph.append(document.createElement('br'));
          inline(paragraph, line);
        } else paragraph = undefined;
      }
    }
  };
})();
