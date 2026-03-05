// ============================================
// INTERACTIVE MIND MAP ENGINE
// ============================================

(function () {
    "use strict";

    // ---- CONFIGURATION ----
    const CONFIG = {
        centerX: 3000,
        centerY: 2000,
        level1Radius: 340,
        level2Radius: 220,
        level3Radius: 150,
        animDelay: 60,
        minZoom: 0.25,
        maxZoom: 2.5,
    };

    // ---- STATE ----
    const state = {
        nodes: [],          // flat list of all rendered nodes
        expandedIds: new Set(["root"]),
        zoom: 0.55,
        panX: 0,
        panY: 0,
        isPanning: false,
        startPanX: 0,
        startPanY: 0,
        startMouseX: 0,
        startMouseY: 0,
    };

    // ---- DOM REFS ----
    const viewport = document.getElementById("mindmapViewport");
    const canvas = document.getElementById("mindmapCanvas");
    const connectionsLayer = document.getElementById("connectionsLayer");
    const detailPanel = document.getElementById("detailPanel");
    const detailContent = document.getElementById("detailContent");
    const detailClose = document.getElementById("detailClose");
    const quizOverlay = document.getElementById("quizOverlay");
    const quizContent = document.getElementById("quizContent");
    const quizClose = document.getElementById("quizClose");
    const toastContainer = document.getElementById("toastContainer");

    // ---- INIT ----
    function init() {
        createParticles();
        centerView();
        buildMindmap();
        bindGlobalEvents();
    }

    // ---- PARTICLES ----
    function createParticles() {
        const container = document.getElementById("particles");
        const colors = ["#a855f7", "#3b82f6", "#10b981", "#f59e0b", "#ec4899", "#06b6d4"];
        for (let i = 0; i < 30; i++) {
            const p = document.createElement("div");
            p.className = "particle";
            const size = Math.random() * 4 + 2;
            p.style.width = size + "px";
            p.style.height = size + "px";
            p.style.left = Math.random() * 100 + "%";
            p.style.background = colors[Math.floor(Math.random() * colors.length)];
            p.style.animationDuration = (Math.random() * 15 + 10) + "s";
            p.style.animationDelay = (Math.random() * 15) + "s";
            container.appendChild(p);
        }
    }

    // ---- CENTER VIEW ----
    function centerView() {
        const vw = viewport.offsetWidth;
        const vh = viewport.offsetHeight;
        state.panX = vw / 2 - CONFIG.centerX * state.zoom;
        state.panY = vh / 2 - CONFIG.centerY * state.zoom;
        applyTransform();
    }

    function applyTransform() {
        canvas.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
    }

    // ---- BUILD MINDMAP ----
    function buildMindmap() {
        clearCanvas();
        state.nodes = [];
        layoutNode(MINDMAP_DATA, CONFIG.centerX, CONFIG.centerY, 0, null);
        renderConnections();
        animateNodesIn();
    }

    function clearCanvas() {
        // Remove all node elements
        canvas.querySelectorAll(".mm-node").forEach(el => el.remove());
        connectionsLayer.innerHTML = "";
    }

    // ---- LAYOUT ENGINE ----
    function layoutNode(data, cx, cy, delayIndex, parentBranchIndex) {
        const branchIdx = data.branchIndex || parentBranchIndex || 1;
        const nodeInfo = {
            data: data,
            x: cx,
            y: cy,
            branchIndex: branchIdx,
            element: null,
        };
        state.nodes.push(nodeInfo);

        // Create DOM element
        const el = createNodeElement(data, cx, cy, branchIdx, delayIndex);
        nodeInfo.element = el;
        canvas.appendChild(el);

        // Layout children if expanded
        if (data.children && data.children.length > 0 && state.expandedIds.has(data.id)) {
            const childCount = data.children.length;
            let radius, startAngle, totalAngle;

            if (data.level === 0) {
                // Central node: spread children in a full circle
                radius = CONFIG.level1Radius;
                startAngle = -Math.PI / 2;
                totalAngle = Math.PI * 2;
            } else if (data.level === 1) {
                // Primary branch: fan out from the branch angle
                radius = CONFIG.level2Radius;
                const baseAngle = Math.atan2(cy - CONFIG.centerY, cx - CONFIG.centerX);
                totalAngle = Math.PI * 0.7;
                startAngle = baseAngle - totalAngle / 2;
            } else {
                // Secondary/Tertiary: tighter fan
                radius = CONFIG.level3Radius;
                const baseAngle = Math.atan2(cy - CONFIG.centerY, cx - CONFIG.centerX);
                totalAngle = Math.PI * 0.5;
                startAngle = baseAngle - totalAngle / 2;
            }

            data.children.forEach((child, i) => {
                const angle = childCount === 1
                    ? startAngle + totalAngle / 2
                    : startAngle + (totalAngle / (childCount - 1 || 1)) * i;
                const childX = cx + Math.cos(angle) * radius;
                const childY = cy + Math.sin(angle) * radius;
                layoutNode(child, childX, childY, delayIndex + i + 1, branchIdx);
            });
        }
    }

    // ---- CREATE NODE ELEMENT ----
    function createNodeElement(data, x, y, branchIndex, delayIndex) {
        const el = document.createElement("div");
        el.className = `mm-node level-${data.level} branch-${branchIndex}`;
        el.dataset.id = data.id;
        el.style.left = x + "px";
        el.style.top = y + "px";
        el.style.transform = "translate(-50%, -50%) scale(0)";

        // Emoji
        if (data.emoji) {
            const emojiSpan = document.createElement("span");
            emojiSpan.className = "node-emoji";
            emojiSpan.textContent = data.emoji;
            el.appendChild(emojiSpan);
        }

        // Label
        const label = document.createElement("span");
        label.className = "node-label";
        label.textContent = data.label.replace(/\n/g, " ");
        el.appendChild(label);

        // Expand button (if has children)
        if (data.children && data.children.length > 0) {
            const expandBtn = document.createElement("div");
            expandBtn.className = "node-expand-btn" + (state.expandedIds.has(data.id) ? " expanded" : "");
            expandBtn.textContent = state.expandedIds.has(data.id) ? "+" : "+";
            expandBtn.title = state.expandedIds.has(data.id) ? "Collapse" : "Expand";
            expandBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                toggleExpand(data.id);
            });
            el.appendChild(expandBtn);
        }

        // Info button
        if (data.description || data.quiz) {
            const infoBtn = document.createElement("div");
            infoBtn.className = "node-info-btn";
            infoBtn.textContent = "i";
            infoBtn.title = "Learn more";
            infoBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                openDetail(data);
            });
            el.appendChild(infoBtn);
        }

        // Click handler
        el.addEventListener("click", () => {
            if (data.children && data.children.length > 0) {
                toggleExpand(data.id);
            } else {
                openDetail(data);
            }
        });

        // Store delay for animation
        el.dataset.delay = delayIndex;

        return el;
    }

    // ---- ANIMATE NODES IN ----
    function animateNodesIn() {
        const nodeEls = canvas.querySelectorAll(".mm-node");
        nodeEls.forEach((el) => {
            const delay = parseInt(el.dataset.delay) * CONFIG.animDelay;
            setTimeout(() => {
                el.style.transform = "translate(-50%, -50%) scale(1)";
                el.style.opacity = "1";
                el.classList.add("visible");
            }, delay);
        });
    }

    // ---- TOGGLE EXPAND/COLLAPSE ----
    function toggleExpand(id) {
        if (state.expandedIds.has(id)) {
            // Collapse: remove this and all descendant ids
            collapseRecursive(id);
        } else {
            state.expandedIds.add(id);
        }
        buildMindmap();
        showToast(state.expandedIds.has(id) ? "🔓 Branch expanded" : "🔒 Branch collapsed", "info");
    }

    function collapseRecursive(id) {
        state.expandedIds.delete(id);
        const node = findNodeData(MINDMAP_DATA, id);
        if (node && node.children) {
            node.children.forEach(c => collapseRecursive(c.id));
        }
    }

    function findNodeData(node, id) {
        if (node.id === id) return node;
        if (node.children) {
            for (const child of node.children) {
                const found = findNodeData(child, id);
                if (found) return found;
            }
        }
        return null;
    }

    // ---- RENDER CONNECTIONS ----
    function renderConnections() {
        connectionsLayer.innerHTML = "";
        renderConnectionsRecursive(MINDMAP_DATA);
    }

    function renderConnectionsRecursive(data) {
        if (!data.children || !state.expandedIds.has(data.id)) return;
        const parentNode = state.nodes.find(n => n.data.id === data.id);
        if (!parentNode) return;

        data.children.forEach(child => {
            const childNode = state.nodes.find(n => n.data.id === child.id);
            if (!childNode) return;

            const branchIdx = child.branchIndex || parentNode.branchIndex;
            const path = createCurvedPath(parentNode.x, parentNode.y, childNode.x, childNode.y);
            const svgPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
            svgPath.setAttribute("d", path);
            svgPath.setAttribute("class", `connection-path branch-${branchIdx}`);

            // Animate path drawing
            const length = estimatePathLength(parentNode.x, parentNode.y, childNode.x, childNode.y);
            svgPath.style.strokeDasharray = length;
            svgPath.style.strokeDashoffset = length;
            svgPath.style.transition = `stroke-dashoffset 0.8s cubic-bezier(0.25, 0.46, 0.45, 0.94)`;
            setTimeout(() => {
                svgPath.style.strokeDashoffset = "0";
            }, 100);

            connectionsLayer.appendChild(svgPath);

            // Recurse
            renderConnectionsRecursive(child);
        });
    }

    function createCurvedPath(x1, y1, x2, y2) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const cx1 = x1 + dx * 0.4;
        const cy1 = y1;
        const cx2 = x1 + dx * 0.6;
        const cy2 = y2;
        return `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
    }

    function estimatePathLength(x1, y1, x2, y2) {
        return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2) * 1.3;
    }

    // ---- DETAIL PANEL ----
    function openDetail(data) {
        let html = "";

        if (data.emoji) {
            html += `<span class="detail-emoji">${data.emoji}</span>`;
        }
        html += `<h2>${data.label.replace(/\n/g, " ")}</h2>`;

        if (data.description) {
            html += `<p class="detail-description">${data.description}</p>`;
        }

        // Keywords
        if (data.keywords && data.keywords.length > 0) {
            html += `<div class="detail-section">
                <h3>🏷️ Key Terms</h3>
                <div class="keyword-tags">
                    ${data.keywords.map(k => `<span class="keyword-tag">${k}</span>`).join("")}
                </div>
            </div>`;
        }

        // Fun fact
        if (data.description) {
            html += `<div class="detail-section">
                <h3>💡 Did You Know?</h3>
                <div class="fact-card">
                    <span class="fact-icon">🧠</span>
                    <p>${data.description}</p>
                </div>
            </div>`;
        }

        // Quiz button
        if (data.quiz) {
            html += `<button class="quiz-btn" data-id="${data.id}">🎯 Test Your Knowledge</button>`;
        }

        detailContent.innerHTML = html;
        detailPanel.classList.add("open");

        // Bind quiz button
        const quizBtn = detailContent.querySelector(".quiz-btn");
        if (quizBtn) {
            quizBtn.addEventListener("click", () => openQuiz(data));
        }
    }

    function closeDetail() {
        detailPanel.classList.remove("open");
    }

    // ---- QUIZ ----
    function openQuiz(data) {
        const q = data.quiz;
        if (!q) return;

        const letters = ["A", "B", "C", "D"];
        let html = `
            <h3>🎯 Quick Quiz</h3>
            <p class="quiz-topic">${data.label.replace(/\n/g, " ")}</p>
            <p class="quiz-question">${q.question}</p>
            <div class="quiz-options">
                ${q.options.map((opt, i) => `
                    <div class="quiz-option" data-index="${i}">
                        <span class="option-letter">${letters[i]}</span>
                        <span>${opt}</span>
                    </div>
                `).join("")}
            </div>
            <div class="quiz-feedback" id="quizFeedback"></div>
            <button class="quiz-next-btn" id="quizNext">Got it! ✨</button>
        `;

        quizContent.innerHTML = html;
        quizOverlay.classList.add("open");

        let answered = false;

        // Bind option clicks
        quizContent.querySelectorAll(".quiz-option").forEach(opt => {
            opt.addEventListener("click", () => {
                if (answered) return;
                answered = true;

                const idx = parseInt(opt.dataset.index);
                const isCorrect = idx === q.correct;

                // Highlight
                quizContent.querySelectorAll(".quiz-option").forEach(o => {
                    const oIdx = parseInt(o.dataset.index);
                    if (oIdx === q.correct) o.classList.add("correct");
                    if (oIdx === idx && !isCorrect) o.classList.add("incorrect");
                });

                // Feedback
                const fb = document.getElementById("quizFeedback");
                fb.className = `quiz-feedback show ${isCorrect ? "correct-fb" : "incorrect-fb"}`;
                fb.innerHTML = isCorrect
                    ? `<strong>🎉 Correct!</strong><br>${q.explanation}`
                    : `<strong>❌ Not quite!</strong><br>The correct answer is <strong>${q.options[q.correct]}</strong>.<br>${q.explanation}`;

                document.getElementById("quizNext").classList.add("show");

                showToast(isCorrect ? "🎉 Great job!" : "📚 Keep learning!", isCorrect ? "success" : "info");
            });
        });

        // Next button
        document.getElementById("quizNext").addEventListener("click", closeQuiz);
    }

    function closeQuiz() {
        quizOverlay.classList.remove("open");
    }

    // ---- TOAST ----
    function showToast(message, type = "info") {
        const toast = document.createElement("div");
        toast.className = `toast ${type}`;
        toast.textContent = message;
        toastContainer.appendChild(toast);
        setTimeout(() => toast.remove(), 3200);
    }

    // ---- PAN & ZOOM ----
    function bindGlobalEvents() {
        // Pan
        viewport.addEventListener("mousedown", (e) => {
            if (e.target.closest(".mm-node")) return;
            state.isPanning = true;
            state.startMouseX = e.clientX;
            state.startMouseY = e.clientY;
            state.startPanX = state.panX;
            state.startPanY = state.panY;
        });

        window.addEventListener("mousemove", (e) => {
            if (!state.isPanning) return;
            state.panX = state.startPanX + (e.clientX - state.startMouseX);
            state.panY = state.startPanY + (e.clientY - state.startMouseY);
            applyTransform();
        });

        window.addEventListener("mouseup", () => {
            state.isPanning = false;
        });

        // Touch pan
        let touchStartX, touchStartY, touchStartPanX, touchStartPanY;
        viewport.addEventListener("touchstart", (e) => {
            if (e.touches.length === 1 && !e.target.closest(".mm-node")) {
                touchStartX = e.touches[0].clientX;
                touchStartY = e.touches[0].clientY;
                touchStartPanX = state.panX;
                touchStartPanY = state.panY;
            }
        }, { passive: true });

        viewport.addEventListener("touchmove", (e) => {
            if (e.touches.length === 1 && touchStartX !== undefined) {
                state.panX = touchStartPanX + (e.touches[0].clientX - touchStartX);
                state.panY = touchStartPanY + (e.touches[0].clientY - touchStartY);
                applyTransform();
            }
        }, { passive: true });

        viewport.addEventListener("touchend", () => {
            touchStartX = undefined;
        });

        // Zoom
        viewport.addEventListener("wheel", (e) => {
            e.preventDefault();
            const delta = e.deltaY > 0 ? 0.92 : 1.08;
            const newZoom = Math.max(CONFIG.minZoom, Math.min(CONFIG.maxZoom, state.zoom * delta));

            // Zoom towards mouse position
            const rect = viewport.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;

            const ratio = newZoom / state.zoom;
            state.panX = mouseX - ratio * (mouseX - state.panX);
            state.panY = mouseY - ratio * (mouseY - state.panY);
            state.zoom = newZoom;

            applyTransform();
        }, { passive: false });

        // Toolbar buttons
        document.getElementById("btnExpandAll").addEventListener("click", expandAll);
        document.getElementById("btnCollapseAll").addEventListener("click", collapseAll);
        document.getElementById("btnReset").addEventListener("click", resetView);

        // Detail panel close
        detailClose.addEventListener("click", closeDetail);

        // Quiz close
        quizClose.addEventListener("click", closeQuiz);
        quizOverlay.addEventListener("click", (e) => {
            if (e.target === quizOverlay) closeQuiz();
        });

        // Keyboard
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                closeDetail();
                closeQuiz();
            }
        });
    }

    // ---- EXPAND/COLLAPSE ALL ----
    function expandAll() {
        expandRecursive(MINDMAP_DATA);
        buildMindmap();
        showToast("🔓 All branches expanded", "success");
    }

    function expandRecursive(node) {
        state.expandedIds.add(node.id);
        if (node.children) {
            node.children.forEach(c => expandRecursive(c));
        }
    }

    function collapseAll() {
        state.expandedIds.clear();
        state.expandedIds.add("root");
        buildMindmap();
        showToast("🔒 All branches collapsed", "info");
    }

    function resetView() {
        state.zoom = 0.55;
        centerView();
        showToast("🔄 View reset", "info");
    }

    // ---- START ----
    window.addEventListener("DOMContentLoaded", init);
    window.addEventListener("resize", () => {
        // Recenter on resize
        centerView();
    });
})();
