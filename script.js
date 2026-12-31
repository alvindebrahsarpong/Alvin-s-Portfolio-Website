(() => {
  // Keep deployment-specific values in config.js so this script can remain reusable.
  const config = window.PORTFOLIO_CONFIG || {};
  const qs = (selector, root = document) => root.querySelector(selector);
  const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];

  document.getElementById("year").textContent = new Date().getFullYear();
  qs("#profile-image").src = config.profileImage || "assets/alvin-profile.jpg";

  // Apply links only when a configured destination exists; placeholders remain inactive when no value is supplied.
  const applyLink = (id, value) => {
    const element = document.getElementById(id);
    if (element && value) element.href = value;
  };
  ["linkedin-link", "linkedin-detail", "footer-linkedin"].forEach((id) => applyLink(id, config.linkedin));
  ["github-link", "github-detail", "footer-github"].forEach((id) => applyLink(id, config.github));

  // Without an email, the layout keeps its placeholder contact text and no mailto action is created.
  if (config.email) {
    ["email-link", "footer-email"].forEach((id) => applyLink(id, `mailto:${config.email}`));
    const emailLink = qs("#email-link");
    emailLink.querySelector("b").textContent = config.email;
  }

  const menuToggle = qs(".menu-toggle");
  const navLinks = qs(".nav-links");
  menuToggle.addEventListener("click", () => {
    // The aria state mirrors the mobile menu so visual and accessible states remain in sync.
    const open = navLinks.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(open));
  });
  qsa(".nav-links a").forEach((link) => link.addEventListener("click", () => {
    navLinks.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  }));

  // Reveals are one-way: once an element enters the viewport, it stays visible instead of repeatedly animating.
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  qsa(".reveal").forEach((element) => revealObserver.observe(element));

  // Keep the progress indicator and highlighted navigation link in sync with the current scroll position.
  const progress = qs(".scroll-progress span");
  const sections = qsa("main section[id]");
  const navItems = qsa(".nav-links a[href^='#']");
  // Determine the active anchor from the section that has most recently crossed the viewport offset.
  const updateScroll = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.width = `${max > 0 ? (window.scrollY / max) * 100 : 0}%`;
    let current = "home";
    sections.forEach((section) => {
      if (window.scrollY >= section.offsetTop - 180) current = section.id;
    });
    navItems.forEach((link) => link.classList.toggle("active", link.getAttribute("href") === `#${current}`));
  };
  window.addEventListener("scroll", updateScroll, { passive: true });
  updateScroll();

  qs("#back-to-top").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  if (!matchMedia("(pointer: coarse)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    // This pointer effect is limited to precise devices and skipped for users who prefer reduced motion.
    const visual = qs(".hero-visual");
    visual.addEventListener("mousemove", (event) => {
      const rect = visual.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      visual.style.transform = `rotateY(${x * 5}deg) rotateX(${y * -5}deg)`;
    });
    visual.addEventListener("mouseleave", () => visual.style.transform = "none");
  }

  // Draw a lightweight decorative background; reduced-motion users see static particles without animation frames.
  const canvas = qs("#particle-canvas");
  const context = canvas.getContext("2d");
  let particles = [];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Canvas coordinates use CSS pixels; a capped backing-store scale preserves detail on high-DPI displays.
  const resizeCanvas = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    canvas.style.width = `${innerWidth}px`;
    canvas.style.height = `${innerHeight}px`;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    particles = Array.from({ length: innerWidth < 768 ? 28 : 58 }, () => ({
      x: Math.random() * innerWidth, y: Math.random() * innerHeight,
      vx: (Math.random() - 0.5) * 0.12, vy: (Math.random() - 0.5) * 0.12,
      r: Math.random() * 1.2 + 0.3
    }));
  };
  const drawParticles = () => {
    context.clearRect(0, 0, innerWidth, innerHeight);
    context.fillStyle = "rgba(113,217,255,.4)";
    particles.forEach((particle) => {
      if (!reducedMotion) {
        particle.x += particle.vx;
        particle.y += particle.vy;
        if (particle.x < 0 || particle.x > innerWidth) particle.vx *= -1;
        if (particle.y < 0 || particle.y > innerHeight) particle.vy *= -1;
      }
      context.beginPath();
      context.arc(particle.x, particle.y, particle.r, 0, Math.PI * 2);
      context.fill();
    });
    if (!reducedMotion) requestAnimationFrame(drawParticles);
  };
  resizeCanvas();
  drawParticles();
  window.addEventListener("resize", resizeCanvas);

  // Validate enquiries in the browser, then prefer the configured endpoint and fall back to an email draft.
  const form = qs("#contact-form");
  const status = qs("#form-status");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    // The hidden honeypot rejects automated submissions before any network or mail action is attempted.
    if (form.elements.website.value) return;
    if (!form.checkValidity()) {
      status.textContent = "Please complete the required fields.";
      status.style.color = "#ff9c9c";
      form.reportValidity();
      return;
    }
    const data = new FormData(form);
    const message = `New portfolio enquiry\n\nName: ${data.get("name")}\nEmail: ${data.get("email")}\nCompany: ${data.get("company") || "Not provided"}\nService: ${data.get("service")}\nBudget: ${data.get("budget") || "Not provided"}\n\nProject description:\n${data.get("message")}`;

    if (config.contactEndpoint) {
      // A configured endpoint takes precedence and sends the form as JSON instead of opening an email client.
      const submitButton = qs(".form-submit");
      submitButton.disabled = true;
      submitButton.textContent = "Sending...";
      fetch(config.contactEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(data.entries()))
      }).then((response) => {
        if (!response.ok) throw new Error("Submission failed");
        form.reset();
        status.textContent = "Thank you. Your enquiry has been sent.";
        status.style.color = "#65d3aa";
      }).catch(() => {
        status.textContent = "We couldn’t send the enquiry. Please use a direct social link or email.";
        status.style.color = "#ff9c9c";
      }).finally(() => {
        submitButton.disabled = false;
        submitButton.innerHTML = "Send enquiry <span>↗</span>";
      });
    } else if (config.email) {
      // When no endpoint is available, prepare a native mail draft and leave success feedback to the browser.
      window.location.href = `mailto:${config.email}?subject=${encodeURIComponent("Portfolio enquiry — " + data.get("service"))}&body=${encodeURIComponent(message)}`;
      status.textContent = "Your email application should open with the enquiry prepared.";
    } else {
      status.textContent = "Email delivery is not configured yet. Add an email and contact endpoint in config.js.";
      status.style.color = "#ffcc80";
    }
  });
})();
