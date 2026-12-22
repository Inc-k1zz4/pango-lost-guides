export function playCelebration({ boardEl, pangoEl, counterEl, ants }) {
  return new Promise((resolve) => {
    const overlay = document.getElementById("celebrate");
    overlay.classList.add("show");
    pangoEl.src = "./assets/pango/eat.png";
    pangoEl.classList.add("munch");

    const cells = [...boardEl.querySelectorAll(".cell")].filter((cell) => cell.querySelector(".ant-sprite"));
    const counter = counterEl.getBoundingClientRect();
    const flyers = [];

    cells.forEach((cell, index) => {
      const rect = cell.getBoundingClientRect();
      const flyer = document.createElement("img");
      flyer.src = "./assets/ants/ant.png";
      flyer.className = "fly-ant";
      flyer.style.left = `${rect.left + rect.width / 2}px`;
      flyer.style.top = `${rect.top + rect.height / 2}px`;
      document.body.appendChild(flyer);
      flyers.push(flyer);

      const pop = document.createElement("span");
      pop.className = "pop-particle";
      pop.style.left = `${rect.left + rect.width / 2}px`;
      pop.style.top = `${rect.top + rect.height / 2}px`;
      document.body.appendChild(pop);

      requestAnimationFrame(() => {
        flyer.style.transform = `translate3d(${counter.left - rect.left}px, ${counter.top - rect.top}px, 0) scale(0.4)`;
        flyer.style.opacity = "0.15";
        pop.style.transform = "translate3d(-50%, -80%, 0) scale(1.6)";
        pop.style.opacity = "0";
      });

      window.setTimeout(() => {
        flyer.remove();
        pop.remove();
      }, 900 + index * 40);
    });

    window.setTimeout(() => {
      overlay.classList.remove("show");
      pangoEl.classList.remove("munch");
      resolve(ants);
    }, 1400);
  });
}
