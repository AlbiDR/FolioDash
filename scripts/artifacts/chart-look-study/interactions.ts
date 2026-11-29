// Source for the isolated, generated chart look study. Replays the entrances and drives the sparkline hover.
export const STUDY_JS = String.raw`(() => {
  const cards = [...document.querySelectorAll("[data-play]")];
  const play = (card) => {
    card.classList.remove("playing");
    void card.offsetWidth;
    card.classList.add("playing");
  };
  cards.forEach((card) => {
    const button = card.querySelector(".replay");
    if (button) button.addEventListener("click", () => play(card));
    play(card);
  });
  document.getElementById("replay-all")?.addEventListener("click", () => cards.forEach(play));

  document.querySelectorAll(".spark").forEach((spark) => {
    const points = spark.dataset.points.split(";").map((pair) => pair.split(",").map(Number));
    const values = spark.dataset.values.split(";");
    const read = spark.parentElement.querySelector(".spark-read");
    const cross = spark.querySelector(".spark-cross");
    const dot = spark.querySelector(".spark-dot");
    const last = points.length - 1;
    const rest = () => {
      spark.classList.remove("live");
      dot.setAttribute("cx", points[last][0]);
      dot.setAttribute("cy", points[last][1]);
      read.textContent = "";
    };
    spark.addEventListener("pointermove", (event) => {
      const box = spark.getBoundingClientRect();
      const x = ((event.clientX - box.left) * spark.viewBox.baseVal.width) / box.width;
      let nearest = 0;
      points.forEach((point, index) => {
        if (Math.abs(point[0] - x) < Math.abs(points[nearest][0] - x)) nearest = index;
      });
      spark.classList.add("live");
      cross.setAttribute("x1", points[nearest][0]);
      cross.setAttribute("x2", points[nearest][0]);
      dot.setAttribute("cx", points[nearest][0]);
      dot.setAttribute("cy", points[nearest][1]);
      read.textContent = values[nearest];
    });
    spark.addEventListener("pointerleave", rest);
    spark.addEventListener("pointercancel", rest);
  });
})();
`;
