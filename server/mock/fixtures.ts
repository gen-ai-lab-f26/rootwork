// Hand-written sample content for mock mode: an 8-skill class on the time value of money.
// Every number here was worked by hand; the shapes follow the reference's buildMap prompt and Q_SCHEMA.

export interface MockQuestion {
  type: "mc" | "short";
  prompt: string;
  choices?: string[];
  answer?: number;
  rubric?: string[];
  modelAnswer?: string;
  explanation: string;
}

export const MAP = {
  title: "Time Value of Money",
  roots: ["Finance", "Corporate Finance"],
  units: [
    { id: "u1", title: "Growth over time" },
    { id: "u2", title: "Discounting" },
    { id: "u3", title: "Streams of cash flows" }
  ],
  skills: [
    { id: "s1", title: "Why money has time value", summary: "Explain why a dollar today is worth more than a dollar later.", unit: "u1", prereqs: [] },
    { id: "s2", title: "Simple vs. compound interest", summary: "Tell simple from compound interest and compute both.", unit: "u1", prereqs: ["s1"] },
    { id: "s3", title: "Future value of a lump sum", summary: "Use FV = PV × (1 + r)^n to project a single amount forward.", unit: "u1", prereqs: ["s2"] },
    { id: "s4", title: "Present value of a lump sum", summary: "Discount a single future amount back to today.", unit: "u2", prereqs: ["s3"] },
    { id: "s5", title: "APR vs. effective annual rate", summary: "Convert a stated rate with compounding into its effective annual rate.", unit: "u2", prereqs: ["s2"] },
    { id: "s6", title: "Annuities", summary: "Value a fixed payment made every period for a set number of periods.", unit: "u3", prereqs: ["s4"] },
    { id: "s7", title: "Perpetuities", summary: "Value a payment that continues forever, level or growing.", unit: "u3", prereqs: ["s4"] },
    { id: "s8", title: "Net present value", summary: "Decide whether a project adds value by computing its NPV.", unit: "u3", prereqs: ["s4", "s6"] }
  ]
};

// Round 1: one foundational question per skill, in skill order. Four short, four MC.
export const ROUND1: MockQuestion[] = [
  {
    type: "short",
    prompt: "In 1-3 sentences, explain why $100 received today is worth more than $100 received one year from now.",
    rubric: ["Money received today can be invested to earn a return", "Waiting means giving up that return, so today's $100 grows to more than $100 by next year"],
    modelAnswer: "Money in hand today can be invested to earn interest, so $100 now grows to more than $100 in a year. Waiting means giving up that return.",
    explanation: "This is the core idea of the time value of money: a delay has an opportunity cost equal to the return the money could have earned."
  },
  {
    type: "mc",
    prompt: "You deposit $1,000 at 10% a year for 2 years. How much more do you end up with under annual compounding than under simple interest?",
    choices: ["$0", "$10", "$20", "$100"],
    answer: 1,
    explanation: "Simple interest gives $1,200; compounding gives $1,000 × 1.1^2 = $1,210. The extra $10 is 10% interest on the first year's $100 of interest."
  },
  {
    type: "short",
    prompt: "Write the formula for the future value of a single amount invested for n years at annual rate r, and use it to find the future value of $500 invested for 3 years at 8% (to the nearest dollar).",
    rubric: ["States FV = PV × (1 + r)^n", "Computes a future value of about $630"],
    modelAnswer: "FV = PV × (1 + r)^n, so 500 × 1.08^3 ≈ $630.",
    explanation: "1.08^3 = 1.2597, and 500 × 1.2597 = 629.86, which rounds to $630."
  },
  {
    type: "mc",
    prompt: "What is the present value of $1,210 received in 2 years if the discount rate is 10% a year?",
    choices: ["$990.00", "$1,008.33", "$1,000.00", "$1,100.00"],
    answer: 2,
    explanation: "PV = 1,210 / 1.1^2 = 1,210 / 1.21 = $1,000."
  },
  {
    type: "short",
    prompt: "A credit card charges an APR of 18%, compounded monthly. Explain why its effective annual rate is higher than 18%, and estimate that effective annual rate.",
    rubric: ["Interest is charged each month on a balance that already includes earlier months' interest", "The effective annual rate is about 19.6%"],
    modelAnswer: "Each month 1.5% is charged on a balance that already includes earlier interest, so the cost compounds: (1.015)^12 − 1 ≈ 19.6%.",
    explanation: "The monthly rate is 18% / 12 = 1.5%, and 1.015^12 = 1.1956, so the effective annual rate is about 19.56%."
  },
  {
    type: "mc",
    prompt: "Which expression gives the present value of $200 paid at the end of each year for 3 years, at a 5% discount rate?",
    choices: ["200 × 1.05^3", "200 × 3 / 1.05^3", "(200 × 3) / 1.05", "200/1.05 + 200/1.05^2 + 200/1.05^3"],
    answer: 3,
    explanation: "Each payment is discounted by the number of years until it arrives, then the present values are added."
  },
  {
    type: "short",
    prompt: "A preferred stock pays $6 a year forever, and investors require a 4% return. What is it worth today, and why doesn't an endless stream of payments have an infinite value?",
    rubric: ["Value = 6 / 0.04 = $150", "Payments further in the future are discounted more, so their present values shrink toward zero and the total stays finite"],
    modelAnswer: "It is worth 6 / 0.04 = $150. Each later payment is discounted more heavily, so the present values shrink toward zero and add up to a finite amount.",
    explanation: "The present value of a level perpetuity is C / r."
  },
  {
    type: "mc",
    prompt: "A project costs $1,000 today and pays $600 at the end of each of the next 2 years. At a 10% discount rate, what is its NPV, and should the firm accept it?",
    choices: ["NPV ≈ $41; accept", "NPV ≈ $200; accept", "NPV ≈ −$41; reject", "NPV ≈ $1,041; accept"],
    answer: 0,
    explanation: "600/1.1 + 600/1.21 = 545.45 + 495.87 = 1,041.32, minus the $1,000 cost gives an NPV of about $41, so the project adds value."
  }
];

// Round 2: for each skill, a harder "stretch" question and a different-angle "probe" question.
export const ROUND2: { stretch: MockQuestion; probe: MockQuestion }[] = [
  {
    stretch: {
      type: "mc",
      prompt: "You are offered $1,000 today or $1,060 in one year. You can earn 7% a year with no risk. Which should you take?",
      choices: ["$1,060 in one year, because it is the larger amount", "$1,000 today, because it grows to $1,070 at 7%", "Either one, since 6% is close to 7%", "$1,060 in one year, because waiting costs nothing"],
      answer: 1,
      explanation: "$1,000 × 1.07 = $1,070, which beats $1,060, so taking the money today and investing it leaves you better off."
    },
    probe: {
      type: "short",
      prompt: "Explain what \"opportunity cost\" means when comparing $100 today with $100 in one year.",
      rubric: ["It is the return that today's money could earn if invested", "Waiting for the later $100 gives up that return"],
      modelAnswer: "The opportunity cost is the return you could earn by investing the $100 now; choosing to wait gives that return up.",
      explanation: "Comparing amounts at different dates always means asking what the earlier money could have earned in the meantime."
    }
  },
  {
    stretch: {
      type: "short",
      prompt: "Compare what $1,000 grows to over 30 years at 6% under simple interest and under annual compounding, and explain why the gap widens over time.",
      rubric: ["Simple interest gives about $2,800 and compounding gives about $5,743", "Compounding earns interest on past interest, so growth speeds up each year"],
      modelAnswer: "Simple: 1,000 + 30 × 60 = $2,800. Compound: 1,000 × 1.06^30 ≈ $5,743. Compounding earns interest on earlier interest, so each year's gain is bigger than the last.",
      explanation: "1.06^30 ≈ 5.743. Simple interest adds the same $60 every year; compound interest adds 6% of a growing balance."
    },
    probe: {
      type: "mc",
      prompt: "Under simple interest, how much interest does $2,000 at 5% a year earn in the third year?",
      choices: ["$110.25", "$300.00", "$100.00", "$315.25"],
      answer: 2,
      explanation: "Simple interest is always figured on the original $2,000, so every year earns 5% × $2,000 = $100."
    }
  },
  {
    stretch: {
      type: "mc",
      prompt: "At 9% a year, compounded annually, roughly how long does it take money to double?",
      choices: ["About 6 years", "About 11 years", "About 9 years", "About 8 years"],
      answer: 3,
      explanation: "The rule of 72 gives 72 / 9 = 8 years; the exact answer is ln 2 / ln 1.09 ≈ 8.04 years."
    },
    probe: {
      type: "short",
      prompt: "In FV = PV × (1 + r)^n, what does n stand for, and what happens to the growth factor (1 + r)^n if n doubles while r stays the same?",
      rubric: ["n is the number of compounding periods", "Doubling n squares the growth factor, so the future value more than doubles"],
      modelAnswer: "n is the number of compounding periods. Doubling n squares (1 + r)^n, so the future value grows by much more than double.",
      explanation: "(1 + r)^(2n) = ((1 + r)^n)^2."
    }
  },
  {
    stretch: {
      type: "short",
      prompt: "Explain why a higher discount rate lowers the present value of a future payment, and find the present value of $1,000 received in 5 years at 12% (to the nearest dollar).",
      rubric: ["A higher rate means money today could grow faster, so less is needed today to match the future amount", "PV is about $567"],
      modelAnswer: "At a higher rate, a smaller amount today grows to the same future sum, so the future payment is worth less now. 1,000 / 1.12^5 ≈ $567.",
      explanation: "1.12^5 = 1.7623, and 1,000 / 1.7623 = 567.43."
    },
    probe: {
      type: "mc",
      prompt: "What is the present value of $500 received in 3 years at a 6% discount rate?",
      choices: ["$419.81", "$410.00", "$595.51", "$471.70"],
      answer: 0,
      explanation: "500 / 1.06^3 = 500 / 1.1910 = $419.81. Discounting for only one year would give $471.70."
    }
  },
  {
    stretch: {
      type: "mc",
      prompt: "Bank A pays 6% compounded monthly. Bank B pays 6.1% compounded annually. Which pays a saver more over a year?",
      choices: ["Bank B, because 6.1% is higher than 6%", "They pay exactly the same", "Bank A, because its effective rate is about 6.17%", "Bank B, because annual compounding loses less to rounding"],
      answer: 2,
      explanation: "Bank A's effective annual rate is 1.005^12 − 1 ≈ 6.17%, which beats Bank B's 6.1%."
    },
    probe: {
      type: "short",
      prompt: "What is the difference between an APR and an effective annual rate (EAR)?",
      rubric: ["APR is the stated yearly rate that ignores compounding within the year", "EAR includes compounding within the year, so it shows the true yearly cost or return"],
      modelAnswer: "APR is the periodic rate times the number of periods, ignoring compounding. EAR includes compounding within the year, so it shows what you actually pay or earn.",
      explanation: "EAR = (1 + APR/m)^m − 1, where m is the number of compounding periods a year."
    }
  },
  {
    stretch: {
      type: "short",
      prompt: "You want $10,000 in 5 years and can earn 4% a year. Would an ordinary annuity (deposits at the end of each year) or an annuity due (deposits at the start) need smaller deposits, and why?",
      rubric: ["The annuity due needs smaller deposits", "Each deposit is made one period earlier, so it earns one extra period of interest"],
      modelAnswer: "The annuity due, because every deposit goes in a year earlier and earns one more year of interest, so each one can be smaller.",
      explanation: "An annuity due's future value is the ordinary annuity's future value times (1 + r)."
    },
    probe: {
      type: "mc",
      prompt: "What is the present value of $100 paid at the end of each year for 2 years at 10%?",
      choices: ["$200.00", "$181.82", "$165.29", "$173.55"],
      answer: 3,
      explanation: "100/1.1 + 100/1.21 = 90.91 + 82.64 = $173.55."
    }
  },
  {
    stretch: {
      type: "mc",
      prompt: "A stock is expected to pay a $2 dividend next year, growing 3% a year forever. If investors require 8%, what is it worth today?",
      choices: ["$25.00", "$40.00", "$66.67", "$41.20"],
      answer: 1,
      explanation: "A growing perpetuity is worth C / (r − g) = 2 / (0.08 − 0.03) = $40. The next dividend is already $2, so it isn't grown again."
    },
    probe: {
      type: "short",
      prompt: "Write the formula for the present value of a level perpetuity and say what each symbol stands for.",
      rubric: ["PV = C / r", "C is the payment each period and r is the discount rate per period"],
      modelAnswer: "PV = C / r, where C is the fixed payment each period and r is the discount rate per period.",
      explanation: "The formula assumes the first payment comes one period from now."
    }
  },
  {
    stretch: {
      type: "short",
      prompt: "A project has an NPV of $50 at a 10% discount rate. Explain what a positive NPV means for the firm's owners, and what happens to the NPV if the discount rate rises.",
      rubric: ["A positive NPV means the project returns more than required, adding about $50 of value today", "A higher discount rate lowers the present value of future cash flows, so NPV falls"],
      modelAnswer: "It earns more than the 10% required return and adds about $50 of value for the owners today. A higher discount rate shrinks the present value of the later cash flows, so NPV falls.",
      explanation: "NPV measures value added in today's dollars, after covering the required return."
    },
    probe: {
      type: "mc",
      prompt: "A project costs $500 today and returns $550 in one year. At what discount rate is its NPV exactly zero?",
      choices: ["5%", "50%", "10%", "9.1%"],
      answer: 2,
      explanation: "550 / 1.10 = 500, so NPV is zero at 10%; that rate is the project's IRR."
    }
  }
];
