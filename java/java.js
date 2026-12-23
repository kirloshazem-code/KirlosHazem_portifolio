// ============================================
// INTRO: PARTICLE PRELOADER + WIREFRAME REVEAL
// ============================================
window.khIntroDone = false;

// Runs a function once the intro has finished
function whenIntroDone(fn) {
    if (window.khIntroDone) fn();
    else document.addEventListener('kh:ready', fn, { once: true });
}

(function () {
    'use strict';

    const root = document.getElementById('kh-preloader');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let safety = 0;
    let removed = false;

    // Let the page start its own animations
    function ready() {
        if (window.khIntroDone) return;
        window.khIntroDone = true;
        document.body.classList.remove('kh-loading');
        document.body.classList.add('kh-ready');
        document.dispatchEvent(new CustomEvent('kh:ready'));
    }

    function remove() {
        if (removed) return;
        removed = true;
        cancelAnimationFrame(raf);
        clearTimeout(safety);
        ready();
        if (root) root.remove();
    }

    // Other DOMContentLoaded listeners must be registered first
    if (!root || reduceMotion || !Element.prototype.animate) {
        setTimeout(remove, 0);
        return;
    }

    try {
        start();
    } catch (err) {
        console.error('Intro error:', err);
        setTimeout(remove, 0);
    }

    function start() {
        const intro = root.querySelector('.kh-intro');
        const wire = root.querySelector('.kh-wire');
        const svg = root.querySelector('.kh-wire-svg');
        const line = root.querySelector('.kh-scanline');
        const canvas = root.querySelector('.kh-canvas');
        const ctx = canvas.getContext('2d');
        const percent = root.querySelector('.kh-percent');
        const barFill = root.querySelector('.kh-bar span');
        const status = root.querySelector('.kh-status');
        const skip = root.querySelector('.kh-skip');

        const FORM_TIME = 2600; // particles gathering + short hold
        const mouse = { x: -9999, y: -9999 };
        let particles = [];
        let W = 0, H = 0, fontSize = 0;
        let startTime = 0;
        let revealing = false;

        // Glow sprites are drawn once (much faster than shadowBlur)
        const sprites = ['#5ab7ff', '#8a3dff', '#ff2fb4'].map(color => {
            const s = document.createElement('canvas');
            s.width = s.height = 24;
            const g = s.getContext('2d');
            const grad = g.createRadialGradient(12, 12, 0, 12, 12, 12);
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.25, color);
            grad.addColorStop(1, 'transparent');
            g.fillStyle = grad;
            g.fillRect(0, 0, 24, 24);
            return s;
        });

        // Read the pixels of "KH" and turn them into particle targets
        function build() {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = window.innerWidth;
            H = window.innerHeight;
            canvas.width = W * dpr;
            canvas.height = H * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            const off = document.createElement('canvas');
            off.width = W;
            off.height = H;
            const o = off.getContext('2d', { willReadFrequently: true });
            fontSize = Math.min(W * 0.32, H * 0.38, 320);
            o.font = `700 ${fontSize}px Michroma, Poppins, sans-serif`;
            o.textAlign = 'center';
            o.textBaseline = 'middle';
            o.fillStyle = '#fff';
            o.fillText('KH', W / 2, H / 2);

            const data = o.getImageData(0, 0, W, H).data;
            const gap = Math.max(4, Math.round(fontSize / 46));
            const points = [];
            for (let y = 0; y < H; y += gap) {
                for (let x = 0; x < W; x += gap) {
                    if (data[(y * W + x) * 4 + 3] > 128) points.push({ x, y });
                }
            }

            particles = points.map(pt => {
                const angle = Math.random() * Math.PI * 2;
                const dist = Math.max(W, H) * (0.35 + Math.random() * 0.5);
                const ratio = (pt.x - (W / 2 - fontSize)) / (fontSize * 2);
                return {
                    tx: pt.x, ty: pt.y,
                    sx: W / 2 + Math.cos(angle) * dist,
                    sy: H / 2 + Math.sin(angle) * dist,
                    ox: 0, oy: 0,
                    delay: Math.random() * 500,
                    size: 5 + Math.random() * 5,
                    phase: Math.random() * Math.PI * 2,
                    sprite: sprites[ratio < 0.4 ? 0 : ratio < 0.6 ? 1 : 2]
                };
            });
        }

        function drawRings(t) {
            const r = fontSize * 1.2;
            ctx.save();
            ctx.translate(W / 2, H / 2);
            ctx.lineWidth = 1;
            [[r, 0.0006, '#5ab7ff'], [r * 1.14, -0.0004, '#ff2fb4']].forEach(([radius, speed, color]) => {
                ctx.save();
                ctx.rotate(t * speed);
                ctx.strokeStyle = color;
                ctx.globalAlpha = 0.35;
                ctx.setLineDash([radius * 0.9, radius * 0.5, 6, 14]);
                ctx.beginPath();
                ctx.arc(0, 0, Math.min(radius, W * 0.47), 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            });
            ctx.restore();
        }

        function frame(now) {
            if (!startTime) startTime = now;
            const t = now - startTime;

            ctx.clearRect(0, 0, W, H);
            drawRings(t);
            ctx.globalCompositeOperation = 'lighter';

            particles.forEach(p => {
                const k = Math.min(Math.max((t - p.delay) / 1500, 0), 1);
                const e = 1 - Math.pow(1 - k, 4);
                let x = p.sx + (p.tx - p.sx) * e;
                let y = p.sy + (p.ty - p.sy) * e;

                // Mouse / finger pushes the particles away
                const dx = x - mouse.x, dy = y - mouse.y;
                const d = Math.hypot(dx, dy);
                let pushX = 0, pushY = 0;
                if (d < 90 && d > 0) {
                    pushX = (dx / d) * (90 - d) * 0.8;
                    pushY = (dy / d) * (90 - d) * 0.8;
                }
                p.ox += (pushX - p.ox) * 0.12;
                p.oy += (pushY - p.oy) * 0.12;

                x += p.ox + Math.sin(t * 0.004 + p.phase) * 1.2;
                y += p.oy + Math.cos(t * 0.004 + p.phase) * 1.2;
                ctx.drawImage(p.sprite, x - p.size / 2, y - p.size / 2, p.size, p.size);
            });

            ctx.globalCompositeOperation = 'source-over';

            const progress = Math.min(t / FORM_TIME, 1);
            const value = Math.round(progress * 100);
            percent.textContent = value + '%';
            barFill.style.width = value + '%';
            status.textContent = value < 40 ? 'Collecting data'
                : value < 75 ? 'Cleaning data'
                : value < 100 ? 'Building dashboard' : 'Ready';

            if (progress >= 1 && !revealing) reveal();
            raf = requestAnimationFrame(frame);
        }

        // Draw outlines of the real page elements
        function buildWireframe() {
            const NS = 'http://www.w3.org/2000/svg';
            svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
            svg.innerHTML = '';

            const targets = document.querySelectorAll(
                '.navbar, .navbar .logo, .nav-links li, .mobile-menu-btn, .hero-eyebrow, ' +
                '.hero-title span, .hero-roles, .hero-subtitle, .hero-badge, .cta-circle, ' +
                '.download-btn, .stat, .avatar-frame, .floating-icon'
            );

            let index = 0;
            targets.forEach(el => {
                const r = el.getBoundingClientRect();
                if (!r.width || !r.height || r.top > window.innerHeight || r.bottom < 0) return;
                if (getComputedStyle(el).visibility === 'hidden') return;

                const round = el.classList.contains('floating-icon');
                const shape = document.createElementNS(NS, 'rect');
                shape.setAttribute('x', r.left);
                shape.setAttribute('y', r.top);
                shape.setAttribute('width', r.width);
                shape.setAttribute('height', r.height);
                shape.setAttribute('rx', round ? r.width / 2 : 8);
                shape.setAttribute('pathLength', '1');
                shape.style.animationDelay = `${index++ * 45}ms`;
                svg.appendChild(shape);

                // Cross lines for the image placeholder
                if (el.classList.contains('avatar-frame')) {
                    const path = document.createElementNS(NS, 'path');
                    path.setAttribute('d',
                        `M${r.left} ${r.top}L${r.right} ${r.bottom}M${r.right} ${r.top}L${r.left} ${r.bottom}`);
                    path.setAttribute('pathLength', '1');
                    path.style.animationDelay = '500ms';
                    svg.appendChild(path);
                }
            });
        }

        // Glowing line that sweeps left to right and erases a layer
        function wipe(layer, duration) {
            const options = { duration, easing: 'cubic-bezier(0.77, 0, 0.18, 1)', fill: 'forwards' };
            line.animate(
                [{ left: '0%', opacity: 1 }, { left: '100%', opacity: 1 }],
                { duration, easing: options.easing }
            );
            return layer.animate(
                [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }],
                options
            ).finished;
        }

        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

        async function reveal() {
            revealing = true;
            buildWireframe();
            wire.classList.add('draw');
            await wipe(intro, 900);          // wipe 1: particles -> wireframe
            cancelAnimationFrame(raf);
            await wait(650);
            if (removed) return;
            ready();                         // page animations start
            await wipe(wire, 1000);          // wipe 2: wireframe -> real page
            remove();
        }

        function move(x, y) { mouse.x = x; mouse.y = y; }
        root.addEventListener('pointermove', e => move(e.clientX, e.clientY));
        root.addEventListener('pointerdown', e => move(e.clientX, e.clientY));
        root.addEventListener('pointerleave', () => move(-9999, -9999));
        skip.addEventListener('click', remove);
        window.addEventListener('resize', () => { if (!removed && !revealing) build(); });

        // The page is never left stuck behind the intro
        safety = setTimeout(remove, 9000);

        // Wait for the font (max 800ms)
        const font = document.fonts
            ? document.fonts.load('700 100px Michroma', 'KH').catch(() => {})
            : Promise.resolve();

        Promise.race([font, wait(800)]).then(() => {
            if (removed) return;
            build();
            raf = requestAnimationFrame(frame);
        }).catch(remove);
    }
})();

// ============================================
// MAIN PORTFOLIO SCRIPT
// ============================================

document.addEventListener('DOMContentLoaded', () => {
    // ======================
    // VARIABLES & ELEMENTS
    // ======================
    const navbar = document.querySelector('.navbar');
    const mobileMenuBtn = document.querySelector('.mobile-menu-btn');
    const navLinks = document.querySelector('.nav-links');
    const backToTopBtn = document.querySelector('.back-to-top');
    const contactForm = document.getElementById('contact-form');
    const skillProgressBars = document.querySelectorAll('.skill-progress');
    const floatingIcons = document.querySelectorAll('.floating-icon');
    const currentYearElement = document.getElementById('current-year');
    const scrollDownBtn = document.querySelector('.scroll-down-btn');
    const avatarFrame = document.querySelector('.avatar-frame');
    
    // Yenfa Certificates Filter
    const filterButtons = document.querySelectorAll('.filter-btn');
    const yenfaItems = document.querySelectorAll('.yenfa-item');

    // ======================
    // INITIAL SETUP
    // ======================
    function initializePage() {
        // Set current year in footer
        if (currentYearElement) {
            currentYearElement.textContent = new Date().getFullYear();
        }
        

        // Create dynamic particles
        createDynamicParticles();
        
        // Initialize skill bars
        animateSkillBars();
        
        // Initialize Yenfa filter
        initYenfaFilter();
        
        // Add loaded class to body
        document.body.classList.add('loaded');
        
        // These wait until the intro is finished
        whenIntroDone(() => {
            animateHeroElements();
            typeWriterEffect();
            setTimeout(() => {
                showNotification('👋 Welcome to my Data Science Portfolio! Explore my skills and projects.', 'info');
            }, 1500);
        });
    }

    // ======================
    // SCROLL HANDLING
    // ======================
    let ticking = false;
    
    function handleScroll() {
        // Navbar scroll effect
        if (window.scrollY > 100) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
        
        // Back to top button
        if (window.scrollY > 500) {
            backToTopBtn.classList.add('active');
        } else {
            backToTopBtn.classList.remove('active');
        }
        
        // Animate elements on scroll
        animateSkillBars();
        
        // Parallax effect for hero section
        updateParallax();
    }
    
    window.addEventListener('scroll', () => {
        if (!ticking) {
            window.requestAnimationFrame(() => {
                handleScroll();
                ticking = false;
            });
            ticking = true;
        }
    });

    // ======================
    // NAVIGATION
    // ======================
    // Mobile menu toggle
    mobileMenuBtn.addEventListener('click', () => {
        navLinks.classList.toggle('active');
        mobileMenuBtn.innerHTML = navLinks.classList.contains('active') 
            ? '<i class="fas fa-times"></i>' 
            : '<i class="fas fa-bars"></i>';
    });

    // Close mobile menu when clicking on a link
    document.querySelectorAll('.nav-links a').forEach(link => {
        link.addEventListener('click', () => {
            navLinks.classList.remove('active');
            mobileMenuBtn.innerHTML = '<i class="fas fa-bars"></i>';
        });
    });

    // Smooth scrolling for anchor links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            if (this.getAttribute('href') === '#') return;
            
            e.preventDefault();
            const targetId = this.getAttribute('href');
            const targetElement = document.querySelector(targetId);
            
            if (targetElement) {
                const headerHeight = navbar.offsetHeight;
                const targetPosition = targetElement.offsetTop - headerHeight;
                
                window.scrollTo({
                    top: targetPosition,
                    behavior: 'smooth'
                });
            }
        });
    });

    // Back to top button
    backToTopBtn.addEventListener('click', () => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });

    // Scroll down button
    if (scrollDownBtn) {
        scrollDownBtn.addEventListener('click', (e) => {
            e.preventDefault();
            const target = document.querySelector('#about-details');
            if (target) {
                const headerHeight = navbar.offsetHeight;
                const targetPosition = target.offsetTop - headerHeight;
                
                window.scrollTo({
                    top: targetPosition,
                    behavior: 'smooth'
                });
            }
        });
    }

    // ======================
// CONTACT FORM
// ======================

if (contactForm) {

    contactForm.addEventListener('submit', async (e) => {

        e.preventDefault();

        const submitBtn = contactForm.querySelector('button[type="submit"]');
        const originalText = submitBtn.innerHTML;

        // Get form data
        const formData = new FormData(contactForm);

        const name = formData.get('name')?.trim();
        const email = formData.get('email')?.trim();
        const message = formData.get('message')?.trim();

        // Validation
        if (!name || !email || !message) {
            showNotification('Please fill in all fields.', 'error');
            return;
        }

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(email)) {
            showNotification('Please enter a valid email address.', 'error');
            return;
        }

        // Loading state
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending...';
        submitBtn.disabled = true;

        try {

            // Send form to Formspree
            const response = await fetch(contactForm.action, {
                method: 'POST',
                body: formData,
                headers: {
                    'Accept': 'application/json'
                }
            });

            if (response.ok) {

                showNotification(
                    'Message sent successfully! I will get back to you soon!',
                    'success'
                );

                contactForm.reset();

            } else {

                const data = await response.json().catch(() => null);

                if (data && data.errors) {
                    showNotification(
                        data.errors.map(error => error.message).join(', '),
                        'error'
                    );
                } else {
                    showNotification(
                        'Error sending message. Please try again.',
                        'error'
                    );
                }
            }

        } catch (error) {

            console.error('Form submission error:', error);

            showNotification(
                'Error sending message. Please check your connection and try again.',
                'error'
            );

        } finally {

            submitBtn.innerHTML = originalText;
            submitBtn.disabled = false;

        }
    });
}

    // ======================
    // ANIMATIONS & EFFECTS
    // ======================
    function animateHeroElements() {
        const heroTitle = document.querySelector('.hero-title');
        const heroSubtitle = document.querySelector('.hero-subtitle');
        const heroStats = document.querySelector('.hero-stats');
        
        if (heroTitle) heroTitle.style.animation = 'fadeInUp 1s ease-out 0.2s both';
        if (heroSubtitle) heroSubtitle.style.animation = 'fadeInUp 1s ease-out 0.4s both';
        if (heroStats) heroStats.style.animation = 'fadeInUp 1s ease-out 0.6s both';
    }

    function createDynamicParticles() {
        const particlesContainer = document.querySelector('.tech-particles');
        if (!particlesContainer) return;
        
        particlesContainer.innerHTML = '';
        
        for (let i = 0; i < 15; i++) {
            const particle = document.createElement('div');
            particle.className = 'particle';
            
            const size = Math.random() * 3 + 1;
            const posX = Math.random() * 100;
            const delay = Math.random() * 5;
            const duration = 15 + Math.random() * 15;
            
            particle.style.cssText = `
                --i: ${i + 1};
                width: ${size}px;
                height: ${size}px;
                left: ${posX}%;
                animation-delay: ${delay}s;
                animation-duration: ${duration}s;
                opacity: ${Math.random() * 0.3 + 0.1};
            `;
            
            const colors = ['#FFD700', '#33C481', '#5A9BD4', '#FF6B35'];
            particle.style.background = colors[Math.floor(Math.random() * colors.length)];
            
            particlesContainer.appendChild(particle);
        }
    }

    function animateSkillBars() {
    skillProgressBars.forEach(bar => {
        const rect = bar.getBoundingClientRect();

        if (rect.top < window.innerHeight && !bar.classList.contains('animated')) {

            const width = bar.getAttribute('aria-valuenow') + "%";

            bar.style.width = width;
            bar.classList.add('animated');
        }
    });
}
    function updateParallax() {
        const scrolled = window.pageYOffset;
        const rate = scrolled * -0.5;
        const heroSection = document.querySelector('.hero-section');
        
        if (heroSection) {
            heroSection.style.backgroundPosition = `center ${rate}px`;
        }
    }

    function typeWriterEffect() {
        const subtitle = document.querySelector('.hero-subtitle');
        if (!subtitle) return;
        
        const text = subtitle.textContent;
        subtitle.textContent = '';
        let i = 0;
        
        function type() {
            if (i < text.length) {
                subtitle.textContent += text.charAt(i);
                i++;
                setTimeout(type, 50);
            }
        }
        
        setTimeout(type, 1000);
    }

    // ======================
    // FLOATING ICONS
    // ======================
    let iconMovementInterval = null;
    
    floatingIcons.forEach(icon => {
        icon.addEventListener('mouseenter', () => {
            icon.style.zIndex = '1002';
            icon.style.animationPlayState = 'paused';
        });
        
        icon.addEventListener('mouseleave', () => {
            icon.style.zIndex = '1001';
            icon.style.animationPlayState = 'running';
        });
        
        icon.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const skillName = icon.querySelector('.icon-tooltip')?.textContent || 'Skill';
            
            showNotification(`🎯 ${skillName}! This is one of my core skills. Check the Skills section for details.`, 'info');
        });
    });
    
    function startIconMovement() {
        if (iconMovementInterval) return;
        
        iconMovementInterval = setInterval(() => {
            floatingIcons.forEach(icon => {
                if (Math.random() > 0.6) {
                    const baseTransform = icon.classList.contains('icon-powerbi') ? 'translateY(-50%)' : '';
                    const randomX = (Math.random() * 15 - 7.5).toFixed(1);
                    const randomY = (Math.random() * 15 - 7.5).toFixed(1);
                    const randomRotation = (Math.random() * 10 - 5).toFixed(1);
                    
                    icon.style.transition = 'transform 1.2s cubic-bezier(0.34, 1.56, 0.64, 1)';
                    icon.style.transform = `${baseTransform} translate(${randomX}px, ${randomY}px) rotate(${randomRotation}deg) scale(1.05)`;
                    
                    setTimeout(() => {
                        icon.style.transition = 'transform 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)';
                        if (icon.classList.contains('icon-powerbi')) {
                            icon.style.transform = 'translateY(-50%)';
                        } else {
                            icon.style.transform = '';
                        }
                    }, 1200);
                }
            });
        }, 2000);
    }
    
    function stopIconMovement() {
        if (iconMovementInterval) {
            clearInterval(iconMovementInterval);
            iconMovementInterval = null;
            
            floatingIcons.forEach(icon => {
                icon.style.transition = 'transform 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)';
                if (icon.classList.contains('icon-powerbi')) {
                    icon.style.transform = 'translateY(-50%)';
                } else {
                    icon.style.transform = '';
                }
            });
        }
    }

    if (avatarFrame) {
        avatarFrame.addEventListener('mouseenter', startIconMovement);
        avatarFrame.addEventListener('mouseleave', stopIconMovement);
    }

    // ======================
    // NOTIFICATION SYSTEM
    // ======================
    function showNotification(message, type = 'info') {
        document.querySelectorAll('.notification').forEach(notif => notif.remove());
        
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        
        const icons = {
            success: 'fas fa-check-circle',
            error: 'fas fa-exclamation-circle',
            info: 'fas fa-info-circle'
        };
        
        notification.innerHTML = `
            <i class="${icons[type] || icons.info}"></i>
            <span>${message}</span>
            <button class="notification-close" aria-label="Close notification">
                <i class="fas fa-times"></i>
            </button>
        `;
        
        document.body.appendChild(notification);
        
        // Add styles if not already present
        if (!document.querySelector('#notification-styles')) {
            addNotificationStyles();
        }
        
        // Close button
        notification.querySelector('.notification-close').addEventListener('click', () => {
            closeNotification(notification);
        });
        
        // Auto-remove after 5 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                closeNotification(notification);
            }
        }, 5000);
    }
    
    function addNotificationStyles() {
        const style = document.createElement('style');
        style.id = 'notification-styles';
        style.textContent = `
            .notification {
                position: fixed;
                top: 20px;
                right: 20px;
                background: rgba(26, 26, 46, 0.95);
                color: white;
                padding: 15px 20px;
                border-radius: 10px;
                box-shadow: 0 5px 20px rgba(0,0,0,0.3);
                display: flex;
                align-items: center;
                gap: 12px;
                z-index: 10000;
                animation: slideIn 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55);
                border-left: 4px solid;
                max-width: 350px;
                backdrop-filter: blur(10px);
                border: 1px solid rgba(255,255,255,0.1);
            }
            .notification.success { border-left-color: #4CAF50; }
            .notification.error { border-left-color: #f44336; }
            .notification.info { border-left-color: #2196F3; }
            .notification i { 
                font-size: 22px;
                min-width: 24px;
            }
            .notification.success i { color: #4CAF50; }
            .notification.error i { color: #f44336; }
            .notification.info i { color: #2196F3; }
            .notification span {
                flex: 1;
                line-height: 1.4;
                font-size: 0.95rem;
            }
            .notification-close {
                background: rgba(255,255,255,0.1);
                border: none;
                color: white;
                cursor: pointer;
                width: 30px;
                height: 30px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.3s;
                font-size: 14px;
            }
            .notification-close:hover {
                background: rgba(255,255,255,0.2);
                transform: rotate(90deg);
            }
            @keyframes slideIn {
                from { 
                    transform: translateX(100%); 
                    opacity: 0; 
                }
                to { 
                    transform: translateX(0); 
                    opacity: 1; 
                }
            }
            @keyframes slideOut {
                from { 
                    transform: translateX(0); 
                    opacity: 1; 
                }
                to { 
                    transform: translateX(100%); 
                    opacity: 0; 
                }
            }
        `;
        document.head.appendChild(style);
    }
    
    function closeNotification(notification) {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => notification.remove(), 300);
    }

    // ======================
    // INTERACTIVE ELEMENTS
    // ======================
    // Skill items interaction
    document.querySelectorAll('.skill-item').forEach(item => {
        item.addEventListener('click', () => {
            const skillName = item.querySelector('h3').textContent;
            const progress = item.querySelector('.skill-progress')?.style.width || 'Advanced';
            
            showNotification(`💪 ${skillName} - ${progress} proficiency!`, 'info');
        });
    });

    // About cards interaction
    document.querySelectorAll('.about-card').forEach(card => {
        card.addEventListener('mouseenter', () => {
            card.style.transform = 'translateY(-10px)';
        });
        
        card.addEventListener('mouseleave', () => {
            card.style.transform = 'translateY(0)';
        });
    });

    // Project items interaction
    document.querySelectorAll('.item').forEach(item => {
        item.addEventListener('mouseenter', () => {
            const overlay = item.querySelector('.item-overlay');
            const title = item.querySelector('h2');
            
            if (overlay && title) {
                overlay.style.opacity = '1';
                title.style.transform = 'translateY(0)';
            }
        });
        
        item.addEventListener('mouseleave', () => {
            const overlay = item.querySelector('.item-overlay');
            const title = item.querySelector('h2');
            
            if (overlay && title) {
                overlay.style.opacity = '0';
                title.style.transform = 'translateY(20px)';
            }
        });
        
        item.addEventListener('click', () => {
            const title = item.querySelector('h2').textContent;
            const description = item.querySelector('p')?.textContent || '';
            showNotification(`🚀 ${title} - ${description}`, 'info');
        });
    });

    // Certificate items interaction
    document.querySelectorAll('.certificates .item').forEach(item => {
        item.addEventListener('click', function() {
            const certificateTitle = this.querySelector('h2').textContent;
            const issuer = this.querySelector('p').textContent;
            
            showNotification(`📜 ${certificateTitle} - ${issuer}`, 'info');
        });
    });

    // Soft skills interaction
    document.querySelectorAll('.soft-skills .skill-item').forEach(item => {
        item.addEventListener('mouseenter', function() {
            const icon = this.querySelector('.skill-header i');
            if (icon) {
                icon.style.transform = 'scale(1.2) rotate(360deg)';
                icon.style.transition = 'transform 0.6s ease';
            }
        });
        
        item.addEventListener('mouseleave', function() {
            const icon = this.querySelector('.skill-header i');
            if (icon) {
                icon.style.transform = 'scale(1) rotate(0deg)';
            }
        });
    });

    // Web skills interaction
    document.querySelectorAll('.web-skills .skill-item').forEach(item => {
        item.addEventListener('click', () => {
            const skillName = item.querySelector('h3').textContent;
            
            showNotification(`🌐 ${skillName} - Essential for modern web development`, 'info');
        });
    });

    // ======================
    // YENFA CERTIFICATES FILTER
    // ======================
    function initYenfaFilter() {
        filterButtons.forEach(button => {
            button.addEventListener('click', () => {
                // Remove active class from all buttons
                filterButtons.forEach(btn => btn.classList.remove('active'));
                
                // Add active class to clicked button
                button.classList.add('active');
                
                // Get filter value
                const filterValue = button.getAttribute('data-filter');
                
                // Filter items
                yenfaItems.forEach(item => {
                    if (filterValue === 'all') {
                        item.style.display = 'block';
                        setTimeout(() => {
                            item.style.opacity = '1';
                            item.style.transform = 'translateY(0)';
                        }, 10);
                    } else {
                        if (item.getAttribute('data-category') === filterValue) {
                            item.style.display = 'block';
                            setTimeout(() => {
                                item.style.opacity = '1';
                                item.style.transform = 'translateY(0)';
                            }, 10);
                        } else {
                            item.style.opacity = '0';
                            item.style.transform = 'translateY(20px)';
                            setTimeout(() => {
                                item.style.display = 'none';
                            }, 300);
                        }
                    }
                });
            });
        });
    }

    // ======================
    // INTERSECTION OBSERVERS
    // ======================
    const softSkillsObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const skillItems = entry.target.querySelectorAll('.skill-item');
                skillItems.forEach((item, index) => {
                    setTimeout(() => {
                        item.style.animation = `fadeInUp 0.5s ease-out ${index * 0.1}s both`;
                    }, 100);
                });
                softSkillsObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.3 });

    const sectionsObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('in-view');
            }
        });
    }, { 
        root: null,
        rootMargin: '50px',
        threshold: 0.1 
    });

    // Observe elements
    const softSkillsSection = document.querySelector('.soft-skills');
    if (softSkillsSection) {
        softSkillsObserver.observe(softSkillsSection);
    }
    
    document.querySelectorAll('section').forEach(section => {
        sectionsObserver.observe(section);
    });

    // ======================
    // IMAGE LOADING
    // ======================
    const images = document.querySelectorAll('img');
    images.forEach(img => {
        if (!img.complete) {
            img.style.opacity = '0';
            img.addEventListener('load', () => {
                img.style.transition = 'opacity 0.5s ease';
                img.style.opacity = '1';
            });
        }
    });

    // ======================
    // KEYBOARD NAVIGATION
    // ======================
    document.addEventListener('keydown', (e) => {
        // Escape to close mobile menu
        if (e.key === 'Escape' && navLinks.classList.contains('active')) {
            navLinks.classList.remove('active');
            mobileMenuBtn.innerHTML = '<i class="fas fa-bars"></i>';
        }
        
        // Home key to scroll to top
        if (e.key === 'Home') {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        
        // End key to scroll to bottom
        if (e.key === 'End') {
            e.preventDefault();
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        }
    });

    // ======================
    // PAGE VISIBILITY
    // ======================
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && avatarFrame && iconMovementInterval) {
            stopIconMovement();
            startIconMovement();
        }
    });

    // ======================
    // INITIALIZE EVERYTHING
    // ======================
    initializePage();
});

// تأثير ظهور البطاقات عند التمرير (Scroll Reveal)
document.addEventListener("DOMContentLoaded", () => {
    const observerOptions = {
        threshold: 0.2 // سيبدأ التأثير عندما يظهر 20% من السيكشن
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                // إضافة كلاس الـ animation للبطاقات بالترتيب
                const cards = entry.target.querySelectorAll('.timeline-block');
                cards.forEach((card, index) => {
                    setTimeout(() => {
                        card.style.opacity = "1";
                        card.style.transform = "translateX(0)";
                    }, index * 300); // تأخير 300 مللي ثانية بين كل بطاقة
                });
            }
        });
    }, observerOptions);

    // تفعيل الـ Observer على سيكشن الرحلة المهنية
    const journeySection = document.querySelector('.career-journey');
    if (journeySection) {
        observer.observe(journeySection);
    }
});




/* =========================================================
   PREMIUM SERVICES SECTION - JAVASCRIPT
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {

    /* =====================================================
       SERVICE DETAILS TOGGLE
       ===================================================== */

    const serviceCards = document.querySelectorAll(".service-card");

    serviceCards.forEach(card => {

        const toggle = card.querySelector(".service-toggle");

        if (!toggle) return;

        toggle.addEventListener("click", () => {

            const isActive = card.classList.contains("active");

            // Close all other cards
            serviceCards.forEach(otherCard => {
                otherCard.classList.remove("active");

                const otherToggle =
                    otherCard.querySelector(".service-toggle");

                if (otherToggle) {
                    otherToggle.innerHTML =
                        'View Details <i class="fas fa-arrow-right"></i>';
                }
            });

            // Open clicked card
            if (!isActive) {

                card.classList.add("active");

                toggle.innerHTML =
                    'Hide Details <i class="fas fa-arrow-up"></i>';
            }

        });

    });


    /* =====================================================
       SCROLL REVEAL
       ===================================================== */

    const revealElements =
        document.querySelectorAll(".reveal");

    if ("IntersectionObserver" in window) {

        const revealObserver = new IntersectionObserver(
            (entries, observer) => {

                entries.forEach(entry => {

                    if (entry.isIntersecting) {

                        entry.target.classList.add("visible");

                        observer.unobserve(entry.target);
                    }

                });

            },
            {
                threshold: 0.12,
                rootMargin: "0px 0px -50px 0px"
            }
        );

        whenIntroDone(() => {
            revealElements.forEach(element => {
                revealObserver.observe(element);
            });
        });

    } else {

        revealElements.forEach(element => {
            element.classList.add("visible");
        });

    }


    /* =====================================================
       COUNTER ANIMATION
       ===================================================== */

    const counters =
        document.querySelectorAll(".counter");

    const animateCounter = counter => {

        const target =
            Number(counter.dataset.target);

        const duration = 1500;

        const startTime = performance.now();

        const updateCounter = currentTime => {

            const elapsed =
                currentTime - startTime;

            const progress =
                Math.min(elapsed / duration, 1);

            // Ease-out effect
            const easedProgress =
                1 - Math.pow(1 - progress, 3);

            const currentValue =
                Math.floor(target * easedProgress);

            counter.textContent =
                currentValue + "+";

            if (progress < 1) {
                requestAnimationFrame(updateCounter);
            } else {
                counter.textContent = target + "+";
            }

        };

        requestAnimationFrame(updateCounter);
    };


    /* =====================================================
       COUNTER OBSERVER
       ===================================================== */

    if ("IntersectionObserver" in window) {

        const counterObserver =
            new IntersectionObserver(
                entries => {

                    entries.forEach(entry => {

                        if (entry.isIntersecting) {

                            animateCounter(entry.target);

                            counterObserver.unobserve(
                                entry.target
                            );
                        }

                    });

                },
                {
                    threshold: 0.5
                }
            );

        counters.forEach(counter => {
            counterObserver.observe(counter);
        });

    } else {

        counters.forEach(counter => {
            counter.textContent =
                counter.dataset.target + "+";
        });

    }


    /* =====================================================
       SMOOTH SCROLL
       ===================================================== */

    document
        .querySelectorAll('.services-section a[href^="#"]')
        .forEach(link => {

            link.addEventListener("click", event => {

                const targetId =
                    link.getAttribute("href");

                const target =
                    document.querySelector(targetId);

                if (!target) return;

                event.preventDefault();

                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });

            });

        });


    /* =====================================================
       SERVICE CARD KEYBOARD ACCESSIBILITY
       ===================================================== */

    serviceCards.forEach(card => {

        card.addEventListener("keydown", event => {

            if (
                event.key === "Enter" ||
                event.key === " "
            ) {

                const toggle =
                    card.querySelector(".service-toggle");

                if (document.activeElement === toggle) {
                    return;
                }

                event.preventDefault();

                toggle?.click();
            }

        });

    });


    /* =====================================================
       STAGGERED CARD ANIMATION
       ===================================================== */

    document
        .querySelectorAll(".services-grid .service-card")
        .forEach((card, index) => {

            card.style.transitionDelay =
                `${index * 0.08}s`;

        });

});

(function () {
    'use strict';
 
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 
    /* ---------- Footer year ---------- */
    var yearEl = document.getElementById('current-year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();
 
    /* ---------- Scroll progress bar ---------- */
    var bar = document.querySelector('.scroll-progress');
    function updateProgress() {
        if (!bar) return;
        var h = document.documentElement;
        var max = h.scrollHeight - h.clientHeight;
        bar.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + '%';
    }
    window.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress();
 
    /* ---------- Rotating role text in the hero ---------- */
    var rotator = document.getElementById('role-rotator');
    if (rotator && !reduceMotion) whenIntroDone(function () {
        var words = ['decisions', 'dashboards', 'insights', 'machine learning', 'impact'];
        var w = 0, c = 0, deleting = false;
        (function tick() {
            var word = words[w];
            rotator.textContent = word.substring(0, c);
            var delay = deleting ? 45 : 95;
            if (!deleting && c === word.length) { deleting = true; delay = 1600; }
            else if (deleting && c === 0) { deleting = false; w = (w + 1) % words.length; delay = 350; }
            c += deleting ? -1 : 1;
            setTimeout(tick, delay);
        })();
    });
 
    /* ---------- Count-up numbers ([data-count]) ---------- */
    var counters = document.querySelectorAll('[data-count]');
    function runCount(el) {
        var target = parseInt(el.getAttribute('data-count'), 10) || 0;
        if (reduceMotion) { el.textContent = target; return; }
        var start = null, dur = 1400;
        function step(ts) {
            if (!start) start = ts;
            var p = Math.min((ts - start) / dur, 1);
            el.textContent = Math.floor(target * (1 - Math.pow(1 - p, 3)));
            if (p < 1) requestAnimationFrame(step); else el.textContent = target;
        }
        requestAnimationFrame(step);
    }
 
    /* ---------- Reveal on scroll (+ timeline blocks) ---------- */
    if ('IntersectionObserver' in window) {
        var revealObs = new IntersectionObserver(function (entries) {
            entries.forEach(function (e) {
                if (e.isIntersecting) {
                    e.target.classList.add('visible');
                    revealObs.unobserve(e.target);
                }
            });
        }, { threshold: 0.12 });
        whenIntroDone(function () {
            document.querySelectorAll('.reveal, .timeline-block').forEach(function (el) { revealObs.observe(el); });
        });
 
        var countObs = new IntersectionObserver(function (entries) {
            entries.forEach(function (e) {
                if (e.isIntersecting) { runCount(e.target); countObs.unobserve(e.target); }
            });
        }, { threshold: 0.6 });
        whenIntroDone(function () {
            counters.forEach(function (el) { countObs.observe(el); });
        });
    } else {
        document.querySelectorAll('.reveal, .timeline-block').forEach(function (el) { el.classList.add('visible'); });
        counters.forEach(runCount);
    }
 
    /* ---------- Active nav link while scrolling ---------- */
    var navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav-links a[href^="#"]'));
    var sections = navLinks.map(function (a) {
        return document.querySelector(a.getAttribute('href'));
    });
 
    function setActive() {
        var y = window.scrollY + window.innerHeight * 0.35;
        var current = 0;
        sections.forEach(function (sec, i) {
            if (sec && sec.offsetTop <= y) current = i;
        });
        navLinks.forEach(function (a, i) { a.classList.toggle('active', i === current); });
    }
    window.addEventListener('scroll', setActive, { passive: true });
    setActive();
 
    /* ---------- Filter bars (projects & certificates) ---------- */
    document.querySelectorAll('.filter-bar').forEach(function (bar) {
        var grid = document.querySelector(bar.getAttribute('data-target'));
        if (!grid) return;
        var items = grid.children;
 
        bar.addEventListener('click', function (ev) {
            var btn = ev.target.closest('.filter-btn');
            if (!btn) return;
 
            bar.querySelectorAll('.filter-btn').forEach(function (b) { b.classList.remove('active'); });
            btn.classList.add('active');
 
            var filter = btn.getAttribute('data-filter');
            Array.prototype.forEach.call(items, function (item) {
                var cats = (item.getAttribute('data-category') || '').split(/\s+/);
                var show = filter === 'all' || cats.indexOf(filter) !== -1;
                item.classList.toggle('is-hidden', !show);
                if (show) { // replay entrance animation
                    item.style.animation = 'none';
                    void item.offsetWidth;
                    item.style.animation = '';
                }
            });
        });
    });
 
    /* ---------- Close mobile menu after tapping a link ---------- */
    var menu = document.querySelector('.nav-links');
    navLinks.forEach(function (a) {
        a.addEventListener('click', function () {
            if (menu) menu.classList.remove('active');
        });
    });
})();

// ============================================
// EXTRA ANIMATIONS
// ============================================
(function () {
    'use strict';

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // Stagger index for cards
    document.querySelectorAll('.skills-grid, .soft-skills-grid').forEach(grid => {
        Array.from(grid.children).forEach((card, i) => card.style.setProperty('--i', i));
    });

    // Ripple on buttons
    document.querySelectorAll('.download-btn, .filter-btn, .service-btn').forEach(btn => {
        btn.addEventListener('click', e => {
            const r = btn.getBoundingClientRect();
            const dot = document.createElement('span');
            dot.className = 'kh-ripple';
            dot.style.left = `${e.clientX - r.left}px`;
            dot.style.top = `${e.clientY - r.top}px`;
            btn.appendChild(dot);
            setTimeout(() => dot.remove(), 650);
        });
    });

    // Mouse-only effects
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    // 3D tilt on project cards
    document.querySelectorAll('.project-card').forEach(card => {
        card.addEventListener('mousemove', e => {
            const r = card.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width - 0.5;
            const y = (e.clientY - r.top) / r.height - 0.5;
            card.style.transform =
                `perspective(900px) rotateX(${-y * 7}deg) rotateY(${x * 7}deg) translateY(-8px)`;
        });
        card.addEventListener('mouseleave', () => { card.style.transform = ''; });
    });

    // Magnetic buttons
    document.querySelectorAll('.cta-circle, .download-btn').forEach(btn => {
        btn.addEventListener('mousemove', e => {
            const r = btn.getBoundingClientRect();
            const x = e.clientX - r.left - r.width / 2;
            const y = e.clientY - r.top - r.height / 2;
            btn.style.translate = `${x * 0.18}px ${y * 0.3}px`;
        });
        btn.addEventListener('mouseleave', () => { btn.style.translate = ''; });
    });

    // Soft glow that follows the cursor
    const glow = document.createElement('div');
    glow.className = 'kh-cursor-glow';
    glow.setAttribute('aria-hidden', 'true');
    document.body.appendChild(glow);
    document.addEventListener('mousemove', e => {
        glow.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
        glow.style.opacity = '1';
    }, { passive: true });
})();
