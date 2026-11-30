(function () {
	"use strict";
	var EXP = "https://explorer.bloz.org", PAGE = 10, data = null, filter = "all", showAll = false, rows = [];
	function $(i) { return document.getElementById(i); }
	function fmt(n, d) { return Number(n).toLocaleString("en-US", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
	function el(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.textContent = h; return e; }
	function link(text, txid) {
		var a = el("a", "txl", text); a.href = EXP + "/tx/" + txid; a.target = "_blank"; a.rel = "noopener"; return a;
	}
	function short(t) { return t.slice(0, 8) + "…" + t.slice(-6); }
	function brief(f) { return f.name.replace(" Fund", "").replace("Community Projects treasury", "Projects treasury"); }
	function byId(funds) { var m = {}; funds.forEach(function (f) { m[f.id] = f; }); return m; }
	function dot(f) {
		var d = el("i", "fdot"); d.style.background = f.color || "#6FE7FF"; d.setAttribute("aria-hidden", "true"); return d;
	}
	function tag(f) {
		var s = el("span", "ftag", brief(f)); s.insertBefore(dot(f), s.firstChild); return s;
	}

	/* ---- one combined chart: balance of every charted fund over time ---- */
	function chart(funds) {
		var box = $("chart"), W = Math.max(280, Math.round(box.clientWidth || 700)), H = W < 480 ? 250 : 320;
		var pad = { l: 56, r: 12, t: 12, b: 28 };
		var lines = funds.filter(function (f) { return f.chart && f.history; });
		var now = Date.now() / 1000, minT = now, maxY = 0;
		lines.forEach(function (f) {
			f._pts = f.history.map(function (h) { return [Date.parse(h[0] + "T00:00:00Z") / 1000, h[1]]; });
			if (f._pts.length) minT = Math.min(minT, f._pts[0][0]);
			f._pts.push([now, f.balance]);
			f._pts.forEach(function (p) { maxY = Math.max(maxY, p[1]); });
		});
		if (!maxY) return;
		var maxT = now, step = Math.pow(10, Math.floor(Math.log10(maxY))); maxY = Math.ceil(maxY / step) * step;
		function X(t) { return pad.l + (t - minT) / (maxT - minT || 1) * (W - pad.l - pad.r); }
		function Y(v) { return H - pad.b - v / maxY * (H - pad.t - pad.b); }
		var g = "", i;
		for (i = 0; i <= 4; i++) {
			g += '<line x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + Y(maxY * i / 4) + '" y2="' + Y(maxY * i / 4) + '" stroke="rgba(111,231,255,.12)"/><text x="' + (pad.l - 6) + '" y="' + (Y(maxY * i / 4) + 4) + '" text-anchor="end" fill="#8d97ab" font-size="11">' + fmt(maxY * i / 4) + "</text>";
		}
		var t0 = new Date(minT * 1000), m = Date.UTC(t0.getUTCFullYear(), t0.getUTCMonth(), 1) / 1000, every = W < 480 ? 2 : 1, n = 0;
		while (m <= maxT) {
			var d = new Date(m * 1000);
			if (n++ % every === 0) g += '<text x="' + Math.max(X(Math.max(m, minT)), pad.l).toFixed(1) + '" y="' + (H - 8) + '" fill="#8d97ab" font-size="11">' + d.toLocaleString("en-US", { month: "short", timeZone: "UTC" }) + "</text>";
			m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000;
		}
		var ls = lines.map(function (f) {
			var st = [], prev = 0;
			if (f._pts[0][0] > minT) st.push([minT, 0]);
			f._pts.forEach(function (p) { if (st.length) st.push([p[0], prev]); st.push(p); prev = p[1]; });
			var dd = st.map(function (p, k) { return (k ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); }).join("");
			return '<path d="' + dd + '" fill="none" stroke="' + (f.color || "#6FE7FF") + '" stroke-width="2.2" stroke-linejoin="round"/>';
		}).join("");
		box.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '">' + g + ls + "</svg>";
		var lg = $("legend"); lg.innerHTML = "";
		lines.forEach(function (f) {
			var s = el("span"), sw = el("i", "lg"); sw.style.background = f.color || "#6FE7FF";
			s.appendChild(sw); s.appendChild(document.createTextNode(f.name + ": " + fmt(f.balance, 0) + " BLOZ")); lg.appendChild(s);
		});
		box.setAttribute("aria-label", "Line chart of the balance of each fund over time: " + lines.map(function (f) { return f.name + " " + fmt(f.balance, 0) + " BLOZ"; }).join(", "));
	}

	/* ---- fund overview: purpose, decider, address, balance ---- */
	function copyBtn(text) {
		var b = el("button", "btn ghost sm", "Copy"); b.type = "button"; b.setAttribute("aria-label", "Copy address");
		b.addEventListener("click", function () {
			(navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 1500); }, function () { b.textContent = "Select & copy"; });
		});
		return b;
	}
	function fundRow(f) {
		var c = el("article", "fr" + (f.status === "prepared" ? " off" : "")); c.setAttribute("role", "listitem");
		var h = el("div", "fr-h"), t = el("h3"); t.appendChild(dot(f)); t.appendChild(document.createTextNode(f.name)); h.appendChild(t);
		h.appendChild(el("span", "fbadge " + f.status, f.status === "prepared" ? "Prepared, not funded" : (f.role || "Active"))); c.appendChild(h);
		var b = el("div", "fr-bal", fmt(f.balance, 2)); b.appendChild(el("small", "", f.unit || "BLOZ")); c.appendChild(b);
		c.appendChild(el("p", "fr-p", f.purpose));
		var meta = el("p", "fr-d"); meta.appendChild(el("span", "ft-l", "Decides")); meta.appendChild(document.createTextNode(" " + f.decides));
		if (f.received != null) { meta.appendChild(document.createTextNode(" · ")); meta.appendChild(el("span", "ft-l", "Received")); meta.appendChild(document.createTextNode(" " + fmt(f.received, 0) + " BLOZ from block rewards")); }
		if (f.paid_out != null) { meta.appendChild(document.createTextNode(" · ")); meta.appendChild(el("span", "ft-l", "Paid out")); meta.appendChild(document.createTextNode(" " + fmt(f.paid_out, 0) + " BLOZ")); }
		if (f.moved_out != null) { meta.appendChild(document.createTextNode(" · ")); meta.appendChild(el("span", "ft-l", "Moved to Growth and Community Funds")); meta.appendChild(document.createTextNode(" " + fmt(f.moved_out, 0) + " BLOZ")); }
		c.appendChild(meta);
		var a = el("div", "addr"); a.appendChild(el("code", "", f.address)); a.appendChild(copyBtn(f.address));
		var x = el("a", "btn sm", "Explorer"); x.href = (f.explorer || EXP + "/address/") + f.address; x.target = "_blank"; x.rel = "noopener"; a.appendChild(x); c.appendChild(a);
		if (f.chain) {
			c.appendChild(el("p", "fr-d", "Unpaid pot (waiting to be paid out to stakers), read live from BNB Smart Chain. Staking: bloz.org/staking/"));
			if (f.locked != null) {
				var lk = el("p", "fr-d"); lk.appendChild(el("span", "ft-l", "Locked by stakers"));
				lk.appendChild(document.createTextNode(" " + fmt(f.locked, 2) + " " + (f.unit || "wBLOZ") + " (their own principal, not part of the pot) · "));
				lk.appendChild(el("span", "ft-l", "Accrued rewards"));
				lk.appendChild(document.createTextNode(" " + fmt(f.accrued, 2) + " · "));
				lk.appendChild(el("span", "ft-l", "Total in contract"));
				lk.appendChild(document.createTextNode(" " + fmt(f.contract_balance, 2) + " " + (f.unit || "wBLOZ")));
				c.appendChild(lk);
			}
			if ((f.movements || []).length) {
				var tp = el("p", "fr-d"); tp.appendChild(el("span", "ft-l", "Pot top-ups"));
				(f.movements || []).forEach(function (m, i) {
					tp.appendChild(document.createTextNode(i ? " · " : " " ));
					var a = el("a", "", m.date + " +" + fmt(m.amount, 0) + " " + (f.unit || "wBLOZ")); a.href = "https://bscscan.com/tx/" + m.txid; a.target = "_blank"; a.rel = "noopener"; tp.appendChild(a);
				});
				c.appendChild(tp);
			}
		}
		return c;
	}

	/* ---- one transaction list for all funds ---- */
	function buildRows(d) {
		var F = byId(d.funds || []), map = {}, out = [];
		function add(r) {
			var o = map[r.txid];
			if (o) { if (r.to) o.to = r.to; if (r.kind === "transfer") o.transfer = true; return; }
			map[r.txid] = r; out.push(r);
		}
		(d.payments || []).forEach(function (p) {
			add({ txid: p.txid, date: p.date, amount: p.amount, kind: "payment", from: "dev", to: null, title: p.purpose, cat: p.category, note: p.note, usd: p.usd, rate: p.usd_rate });
		});
		(d.allocations || []).forEach(function (a) { add({ txid: a.txid, date: a.date, amount: a.amount, kind: "transfer", from: "dev", to: a.fund }); });
		(d.funds || []).forEach(function (f) {
			if (f.id === "dev") return;
			(f.movements || []).forEach(function (m) { if (m.internal && m.dir === "in") add({ txid: m.txid, date: m.date, amount: m.amount, kind: "transfer", from: "dev", to: f.id }); });
		});
		out.forEach(function (r) { if (r.transfer) r.kind = "transfer"; });
		out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
		return out.filter(function (r) { return F[r.from]; });
	}
	function txRow(r, F) {
		var li = el("article", "tr " + r.kind); li.setAttribute("role", "listitem");
		li.appendChild(el("span", "tr-d", r.date));
		li.appendChild(el("span", "tr-a", (r.kind === "payment" ? "−" : "") + fmt(r.amount, 2) + " BLOZ"));
		var mid = el("div", "tr-m"), tags = el("div", "tr-f");
		tags.appendChild(tag(F[r.from]));
		if (r.to && F[r.to]) { tags.appendChild(el("span", "arr", "→")); tags.appendChild(tag(F[r.to])); }
		mid.appendChild(tags);
		var txt = el("p", "tr-x");
		if (r.kind === "transfer") txt.textContent = "Transfer between funds" + (r.cat ? " · " + r.cat : "");
		else {
			txt.appendChild(el("span", "cat", r.cat));
			if (r.title.length > 150) {
				txt.appendChild(document.createTextNode(" " + r.title.slice(0, r.title.lastIndexOf(" ", 140)) + "…"));
				var dt = el("details", "full"); dt.appendChild(el("summary", "", "Full purpose")); dt.appendChild(el("p", "", r.title)); mid.appendChild(txt); mid.appendChild(dt); txt = null;
			} else txt.appendChild(document.createTextNode(" " + r.title));
		}
		if (txt) mid.appendChild(txt);
		if (r.kind === "payment") {
			var sub = [];
			if (r.usd) sub.push("≈ $" + fmt(r.usd, 2) + " at payment date");
			if (r.note) sub.push(r.note);
			if (sub.length) { var n = el("small", "rnote", sub.join(" · ")); if (r.rate) n.title = "1 BLOZ = $" + r.rate + " (daily close on " + r.date + ")"; mid.appendChild(n); }
		}
		li.appendChild(mid);
		var b = el("div", "tr-l"); b.appendChild(link(short(r.txid), r.txid)); li.appendChild(b);
		return li;
	}
	function renderTx() {
		var F = byId(data.funds || []), list = rows.filter(function (r) { return filter === "all" || r.from === filter || r.to === filter; });
		var box = $("txlist"); box.innerHTML = "";
		if (!list.length) box.appendChild(el("p", "empty", "No transactions for this fund yet."));
		(showAll ? list : list.slice(0, PAGE)).forEach(function (r) { box.appendChild(txRow(r, F)); });
		var more = $("txmore");
		more.hidden = list.length <= PAGE;
		more.textContent = showAll ? "Show fewer" : "Show all " + list.length + " transactions";
		var tot = 0, pay = 0, usd = 0; list.forEach(function (r) { tot += r.amount; if (r.kind === "payment") { pay++; usd += r.usd || 0; } });
		var t = list.length ? list.length + " transactions" : "";
		if (pay) t += " · " + pay + " verified payments worth about $" + fmt(usd, 0) + " at the time of payment. " + (data.rate_note || "");
		$("tx-total").textContent = t;
	}
	function chips(funds) {
		var box = $("chips"); box.innerHTML = "";
		[{ id: "all", name: "All funds" }].concat(funds).forEach(function (f) {
			var b = el("button", "chip", f.id === "all" ? f.name : brief(f));
			b.type = "button"; b.setAttribute("aria-pressed", f.id === filter ? "true" : "false");
			b.addEventListener("click", function () {
				filter = f.id; showAll = false;
				Array.prototype.forEach.call(box.children, function (c) { c.setAttribute("aria-pressed", c === b ? "true" : "false"); });
				renderTx();
			});
			box.appendChild(b);
		});
	}

	/* Allocation rule: "discretionary" until a fixed quota is decided. To switch, set in allocation_rule.json
	   {"mode":"fixed","quota":{"growth_pct":..,"community_pct":..,"basis":"..","period":".."}}; this renders it. */
	function rule(r) {
		var t = (r && r.text) || "Periodic allocations decided by the project lead. Every allocation is published on this page.";
		if (r && r.mode === "fixed" && r.quota) {
			var q = r.quota;
			t = "Fixed rule: " + q.growth_pct + "% of " + (q.basis || "the Development Fund income") + " to the Growth Fund and " + q.community_pct + "% to the Community Fund" + (q.period ? ", " + q.period : "") + ". Every allocation is published on this page.";
		}
		$("rule-line").textContent = "Allocations from the Development Fund into the Growth and Community Funds: " + t.charAt(0).toLowerCase() + t.slice(1);
	}
	function render(d) {
		data = d; var funds = d.funds || [];
		$("updtxt").textContent = "Live from the chain at block " + fmt(d.tip) + " · updated " + new Date(d.updated * 1000).toUTCString().replace("GMT", "UTC");
		var all = 0; funds.forEach(function (f) { if (f.chart) all += f.balance; });
		$("chart-note").textContent = "Held in the funds right now: " + fmt(all, 2) + " BLOZ (the Staking Pot counts only its unpaid pot, not the stakers' locked wBLOZ).";
		var g = $("flist"); g.innerHTML = ""; funds.forEach(function (f) { if (f.id !== "projects") g.appendChild(fundRow(f)); });
		if (d.bridge) {
			var b = d.bridge; $("brwrap").hidden = false;
			$("br-line").textContent = "The BLOZ/wBLOZ bridge holds " + fmt(b.reserve, 2) + " native BLOZ in custody against " + fmt(b.wbloz_supply, 2) + " wBLOZ in circulation (" + (b.backed ? "fully backed" : "shortfall") + "). Details: bridge.bloz.org.";
			$("brfill").style.width = Math.min(100, b.reserve / (b.wbloz_supply || 1) * 100).toFixed(1) + "%";
			$("brmeter").setAttribute("aria-label", "Reserve covers " + fmt(b.reserve / (b.wbloz_supply || 1) * 100, 1) + "% of the wBLOZ supply");
		}
		rule(d.allocation_rule);
		var p = $("pend");
		if (d.pending_txs > 0) { p.hidden = false; p.textContent = "Documentation in progress: " + d.pending_txs + " further transactions of the Development Fund (about " + fmt(d.pending_amount, 0) + " BLOZ, including internal change outputs) are visible in the explorer. They are listed above once verified."; } else p.hidden = true;
		rows = buildRows(d);
		if (!$("chips").children.length) chips(funds.filter(function (f) { return f.id !== "projects" && !f.chain; }));
		renderTx(); chart(funds);
	}
	/* Fetch with a 15 s timeout; on failure show an error with a Retry button instead of an endless "Loading". */
	function failed() {
		var u = $("upd"); u.classList.add("err");
		$("updtxt").textContent = data ? "Could not refresh the live data; showing the last loaded state." : "Live data could not be loaded. All addresses can always be checked in the explorer.";
		if (!data) ["flist", "txlist"].forEach(function (i) { $(i).innerHTML = ""; $(i).appendChild(el("p", "muted", "Not available right now.")); });
		var b = $("updretry");
		if (!b) { b = el("button", "btn ghost retry", "Retry"); b.type = "button"; b.id = "updretry"; b.addEventListener("click", load); u.appendChild(b); }
		b.hidden = false; b.disabled = false;
	}
	function load() {
		var b = $("updretry"); if (b) { b.disabled = true; b.textContent = "Loading…"; }
		var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
		fetch("/community/fund/data.json", { cache: "no-cache", signal: ctl ? ctl.signal : undefined })
			.then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
			.then(function (d) { clearTimeout(to); render(d); $("upd").classList.remove("err"); if (b) b.hidden = true; })
			.catch(function () { clearTimeout(to); if (b) b.textContent = "Retry"; failed(); });
	}
	$("txmore").addEventListener("click", function () { showAll = !showAll; renderTx(); });
	var rt, lw = 0;
	window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { var w = $("chart").clientWidth; if (data && w !== lw) { lw = w; chart(data.funds || []); } }, 150); });
	load(); setInterval(load, 600000);
})();
