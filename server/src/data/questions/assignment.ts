import { makeQuestion, type QuestionSeedInput } from './helpers.js';

const questions: QuestionSeedInput[] = [
  {
    "id": "pm-foundation-v1-12-01",
    "dayNumber": 12,
    "conceptId": "foundation-12-1",
    "questionText": "Which operator performs simple assignment without arithmetic?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "=="
      },
      {
        "id": "b",
        "text": "="
      },
      {
        "id": "c",
        "text": "!="
      },
      {
        "id": "d",
        "text": "+="
      }
    ],
    "correctOptionIds": [
      "b"
    ],
    "explanationEnglish": "= binds a name to a value; == compares.",
    "explanationTenglish": "= value assign chesthundi; == compare chesthundi.",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-02",
    "dayNumber": 12,
    "conceptId": "foundation-12-2",
    "questionText": "What is the expanded form of a += 5 for numbers?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "a = 5"
      },
      {
        "id": "b",
        "text": "a + 5"
      },
      {
        "id": "c",
        "text": "a = a + 5"
      },
      {
        "id": "d",
        "text": "a == a + 5"
      }
    ],
    "correctOptionIds": [
      "c"
    ],
    "explanationEnglish": "+= adds to the old value and stores the result.",
    "explanationTenglish": "Old value ki 5 add chesi a lo store chestham.",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-03",
    "dayNumber": 12,
    "conceptId": "foundation-12-3",
    "questionText": "What is printed?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "15"
      },
      {
        "id": "b",
        "text": "5"
      },
      {
        "id": "c",
        "text": "10"
      },
      {
        "id": "d",
        "text": "7"
      }
    ],
    "correctOptionIds": [
      "d"
    ],
    "explanationEnglish": "10 - 3 equals 7.",
    "explanationTenglish": "10 nunchi 3 subtract chesthe 7.",
    "codeSnippet": "a = 10\na -= 3\nprint(a)",
    "exampleCode": "a = 10\na -= 3\nprint(a)",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-04",
    "dayNumber": 12,
    "conceptId": "foundation-12-4",
    "questionText": "What is printed?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "20"
      },
      {
        "id": "b",
        "text": "12"
      },
      {
        "id": "c",
        "text": "5"
      },
      {
        "id": "d",
        "text": "100"
      }
    ],
    "correctOptionIds": [
      "a"
    ],
    "explanationEnglish": "10 multiplied by 2 is 20.",
    "explanationTenglish": "10 ni 2 tho multiply chesthe 20.",
    "codeSnippet": "a = 10\na *= 2\nprint(a)",
    "exampleCode": "a = 10\na *= 2\nprint(a)",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-05",
    "dayNumber": 12,
    "conceptId": "foundation-12-5",
    "questionText": "What is printed?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "5"
      },
      {
        "id": "b",
        "text": "5.0"
      },
      {
        "id": "c",
        "text": "2"
      },
      {
        "id": "d",
        "text": "20"
      }
    ],
    "correctOptionIds": [
      "b"
    ],
    "explanationEnglish": "True division of two integers produces float 5.0.",
    "explanationTenglish": "/ division valla float 5.0 vasthundi.",
    "codeSnippet": "a = 10\na /= 2\nprint(a)",
    "exampleCode": "a = 10\na /= 2\nprint(a)",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-06",
    "dayNumber": 12,
    "conceptId": "foundation-12-6",
    "questionText": "What is printed?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "3.33"
      },
      {
        "id": "b",
        "text": "1"
      },
      {
        "id": "c",
        "text": "3"
      },
      {
        "id": "d",
        "text": "4"
      }
    ],
    "correctOptionIds": [
      "c"
    ],
    "explanationEnglish": "Floor division stores the floor quotient.",
    "explanationTenglish": "// floor quotient 3 ni store chesthundi.",
    "codeSnippet": "a = 10\na //= 3\nprint(a)",
    "exampleCode": "a = 10\na //= 3\nprint(a)",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-07",
    "dayNumber": 12,
    "conceptId": "foundation-12-7",
    "questionText": "What is printed?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "3"
      },
      {
        "id": "b",
        "text": "10"
      },
      {
        "id": "c",
        "text": "0"
      },
      {
        "id": "d",
        "text": "1"
      }
    ],
    "correctOptionIds": [
      "d"
    ],
    "explanationEnglish": "10 divided by 3 leaves remainder 1.",
    "explanationTenglish": "10 ni 3 tho divide chesthe remainder 1.",
    "codeSnippet": "a = 10\na %= 3\nprint(a)",
    "exampleCode": "a = 10\na %= 3\nprint(a)",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-08",
    "dayNumber": 12,
    "conceptId": "foundation-12-8",
    "questionText": "What is printed?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "100"
      },
      {
        "id": "b",
        "text": "20"
      },
      {
        "id": "c",
        "text": "12"
      },
      {
        "id": "d",
        "text": "8"
      }
    ],
    "correctOptionIds": [
      "a"
    ],
    "explanationEnglish": "**= evaluates the power and assigns it back.",
    "explanationTenglish": "10 power 2 ante 100.",
    "codeSnippet": "a = 10\na **= 2\nprint(a)",
    "exampleCode": "a = 10\na **= 2\nprint(a)",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-09",
    "dayNumber": 12,
    "conceptId": "foundation-12-9",
    "questionText": "What is printed after the updates?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "17"
      },
      {
        "id": "b",
        "text": "28"
      },
      {
        "id": "c",
        "text": "14"
      },
      {
        "id": "d",
        "text": "10"
      }
    ],
    "correctOptionIds": [
      "b"
    ],
    "explanationEnglish": "Start at 4; add 3 to get 7, then multiply by 4 to get 28.",
    "explanationTenglish": "4 ki 3 add chesthe 7; 7 ni 4 tho multiply chesthe 28.",
    "codeSnippet": "x = 4\nx += 3\nx *= 4\nprint(x)",
    "exampleCode": "x = 4\nx += 3\nx *= 4\nprint(x)",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-10",
    "dayNumber": 12,
    "conceptId": "foundation-12-10",
    "questionText": "Which value is stored in a?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "8"
      },
      {
        "id": "b",
        "text": "10"
      },
      {
        "id": "c",
        "text": "2"
      },
      {
        "id": "d",
        "text": "12"
      }
    ],
    "correctOptionIds": [
      "c"
    ],
    "explanationEnglish": "a =+ 2 is a normal assignment of positive 2, not an increment.",
    "explanationTenglish": "=+ ante positive 2 assign, += kaadhu.",
    "codeSnippet": "a = 10\na =+ 2",
    "exampleCode": "a = 10\na =+ 2",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-case1",
    "dayNumber": 12,
    "conceptId": "lesson-12-case1",
    "questionText": "What is printed?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "-3"
      },
      {
        "id": "b",
        "text": "3"
      },
      {
        "id": "c",
        "text": "-3.33"
      },
      {
        "id": "d",
        "text": "-4"
      }
    ],
    "correctOptionIds": [
      "d"
    ],
    "explanationEnglish": "Floor division rounds down toward negative infinity.",
    "explanationTenglish": "Negative value ki floor division -4, zero vaipu truncate cheyyadhu.",
    "codeSnippet": "n = -10\nn //= 3\nprint(n)",
    "exampleCode": "n = -10\nn //= 3\nprint(n)",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-case2",
    "dayNumber": 12,
    "conceptId": "lesson-12-case2",
    "questionText": "What happens when a += 1 runs in a new script with no prior definition of a?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "NameError"
      },
      {
        "id": "b",
        "text": "a becomes 1"
      },
      {
        "id": "c",
        "text": "a becomes 0"
      },
      {
        "id": "d",
        "text": "SyntaxError"
      }
    ],
    "correctOptionIds": [
      "a"
    ],
    "explanationEnglish": "The old value of a must exist before it can be updated.",
    "explanationTenglish": "a initialize cheyakapothe old value dorakadu; NameError.",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-case3",
    "dayNumber": 12,
    "conceptId": "lesson-12-case3",
    "questionText": "What is the result of this comparison after assignment?",
    "questionType": "single_mcq",
    "difficulty": "beginner",
    "options": [
      {
        "id": "a",
        "text": "False"
      },
      {
        "id": "b",
        "text": "True"
      },
      {
        "id": "c",
        "text": "5"
      },
      {
        "id": "d",
        "text": "10"
      }
    ],
    "correctOptionIds": [
      "b"
    ],
    "explanationEnglish": "+= updates a to 15; == checks if the value equals 15.",
    "explanationTenglish": "a 15 avuthundi; equality check True.",
    "codeSnippet": "a = 10\na += 5\nprint(a == 15)",
    "exampleCode": "a = 10\na += 5\nprint(a == 15)",
    "maxMarks": 1
  },
  {
    "id": "pm-foundation-v1-12-11",
    "dayNumber": 12,
    "conceptId": "foundation-12-11",
    "questionText": "Read three integers on separate lines: a starting balance, a deposit, and a withdrawal. Update the balance with the deposit and withdrawal (practice += and -=). Print only the final balance. No prompts.",
    "questionType": "write_program",
    "difficulty": "beginner",
    "referenceSolution": "balance = int(input())\ndeposit = int(input())\nwithdrawal = int(input())\nbalance += deposit\nbalance -= withdrawal\nprint(balance)",
    "exampleCode": "balance = int(input())\ndeposit = int(input())\nwithdrawal = int(input())\nbalance += deposit\nbalance -= withdrawal\nprint(balance)",
    "sampleTestCases": [
      {
        "id": "t0",
        "stdin": "100\n50\n20",
        "expectedOutput": "130",
        "isHidden": false,
        "marksWeight": 1
      }
    ],
    "hiddenTestCases": [
      {
        "id": "t1",
        "stdin": "0\n20\n5",
        "expectedOutput": "15",
        "isHidden": true,
        "marksWeight": 1
      },
      {
        "id": "t2",
        "stdin": "200\n0\n200",
        "expectedOutput": "0",
        "isHidden": true,
        "marksWeight": 1
      },
      {
        "id": "t3",
        "stdin": "10\n5\n30",
        "expectedOutput": "-15",
        "isHidden": true,
        "marksWeight": 1
      },
      {
        "id": "t4",
        "stdin": "50\n30\n10",
        "expectedOutput": "70",
        "isHidden": true,
        "marksWeight": 1
      }
    ],
    "maxMarks": 1,
    "estimatedSeconds": 150,
    "explanationEnglish": "Read the starting balance, add the deposit, subtract the withdrawal, then print the updated balance.",
    "explanationTenglish": "Mundu balance read cheyi, deposit ni += tho add cheyi, withdrawal ni -= tho subtract chesi final balance print cheyi."
  }
];
export const assignmentQuestions = questions.map(makeQuestion);

export const assignmentNote = {
  "topic_id": "day-12",
  "description": "Assign and update Python variables using =, +=, -=, *=, /=, //=, %= and **= with beginner-friendly examples.",
  "summary": "Assignment stores a value in a variable. Augmented assignment combines an operation and an update; for numbers, a += 5 has the same result as a = a + 5.",
  "key_takeaways": [
    "Use = to assign a value; use == to compare values.",
    "For numeric variables, a += 5 means a = a + 5.",
    "Use +=, -=, *=, /=, //=, %= and **= to update an existing value.",
    "Division /= returns a float for ordinary integers; //= rounds down toward negative infinity.",
    "Initialize a variable before using augmented assignment; avoid dividing by zero.",
    "Read updates in execution order: each statement uses the latest value."
  ],
  "learning_objectives": [
    "Use = to assign a value; use == to compare values.",
    "For numeric variables, a += 5 means a = a + 5.",
    "Use +=, -=, *=, /=, //=, %= and **= to update an existing value.",
    "Division /= returns a float for ordinary integers; //= rounds down toward negative infinity.",
    "Initialize a variable before using augmented assignment; avoid dividing by zero.",
    "Read updates in execution order: each statement uses the latest value."
  ],
  "code_snippet": {
    "title": "One shortcut, same numeric result",
    "code": "a = 10\na = a + 5\nprint(a)\na = 10\na += 5\nprint(a)",
    "output": "15\n15"
  },
  "pdf_url": "/notes/PythonMama_Day12.pdf",
  "lesson_explanation": "Assignment operators store or update values. The simple assignment operator (=) binds a name to a value: a = 10. It does not test equality. To compare two values, use ==.\n\nAugmented assignment combines an operation with assignment. For ordinary numbers, a += 5 is equivalent to a = a + 5; the previous value of a is read, five is added, and the result becomes the new value. Initialize a before using an augmented operator.\n\nStart with a = 10 for each example: += 5 gives 15, -= 3 gives 7, *= 2 gives 20, /= 2 gives 5.0, //= 3 gives 3, %= 3 gives 1, and **= 2 gives 100. Each example starts independently; do not carry values from one example into the next unless the program actually does that.\n\nTrue division (/) of two integers produces a float. Floor division (//) rounds down toward negative infinity: -10 // 3 is -4. Modulo (%) returns the remainder consistent with floor division. A zero divisor raises ZeroDivisionError for /, // and %.\n\nUpdates happen from top to bottom. If score = 10, score += 2, and score *= 3, the final value is 36. For numbers the augmented form and its expanded form give the same numeric result; with mutable objects such as lists, augmented assignment may modify the original object, so the two forms are not universally interchangeable. Python also supports advanced bitwise augmented assignments and matrix multiplication assignment for compatible types; these are outside today's arithmetic focus.",
  "instagram_reel_url": "https://www.instagram.com/reel/DhM21IWItUb/?avpt=MW5yZXJhNXNqd3Zhaw==",
  "youtube_short_url": "https://youtube.com/shorts/ok2ES8rJgzI?si=RrRyjZZh_YDlJoqG",
  "study_notes": "Assign cheyadam vs compare cheyadam\na = 10 ante a ki ten assign chestham. a == 10 ante a value ten aa ani check chestham. Result True leda False. a value change avvadhu.\n\nShortcut logic\na += 5 ante a = a + 5. Mundu unna value teesukoni five add chesi malli a lo store chestham. Mundu a initialize cheyali.\n\nEight operators (prathi example a = 10 tho start)\n= : value assign chesthundi\n+= 5 : add chesi 15\n-= 3 : subtract chesi 7\n*= 2 : multiply chesi 20\n/= 2 : divide chesi 5.0 (float)\n//= 3 : floor divide chesi 3\n%= 3 : remainder 1\n**= 2 : power calculate chesi 100\n\nSequential updates\nscore = 10, score += 2, score *= 3 ante mundu 12, tarvatha 36. Prathi line latest value ni use chesthundi.\n\nCommon mistakes\na initialize cheyakunda a += 1 rasthe NameError ravachu. /=, //=, %= ki zero divisor ivvakudadhu. =+ anedi += kaadhu: a =+ 5 ante positive five assign chesthundi.",
  "coding_examples": [
    {
      "title": "Simple assignment",
      "code": "a = 10\nprint(a)",
      "output": "10"
    },
    {
      "title": "Addition assignment",
      "code": "a = 10\na += 5\nprint(a)",
      "output": "15"
    },
    {
      "title": "Subtraction assignment",
      "code": "a = 10\na -= 3\nprint(a)",
      "output": "7"
    },
    {
      "title": "Multiplication assignment",
      "code": "a = 10\na *= 2\nprint(a)",
      "output": "20"
    },
    {
      "title": "Division assignment",
      "code": "a = 10\na /= 2\nprint(a)",
      "output": "5.0"
    },
    {
      "title": "Floor division assignment",
      "code": "a = 10\na //= 3\nprint(a)",
      "output": "3"
    },
    {
      "title": "Modulus assignment",
      "code": "a = 10\na %= 3\nprint(a)",
      "output": "1"
    },
    {
      "title": "Exponentiation assignment",
      "code": "a = 10\na **= 2\nprint(a)",
      "output": "100"
    },
    {
      "title": "Update a score step by step",
      "code": "score = 10\nscore += 2\nscore *= 3\nprint(score)",
      "output": "36"
    },
    {
      "title": "Negative floor division",
      "code": "a = -10\na //= 3\nprint(a)",
      "output": "-4"
    }
  ],
  "interview_qa": [
    {
      "question": "What is the difference between = and ==?",
      "answer": "= assigns a value to a name. == compares two values and returns a Boolean for ordinary numbers."
    },
    {
      "question": "What is augmented assignment?",
      "answer": "It combines an operation and assignment in one statement. For ordinary numbers, a += 5 has the same numeric result as a = a + 5."
    },
    {
      "question": "What does a = 10; a /= 2 produce?",
      "answer": "5.0. True division of ordinary integers returns a float."
    },
    {
      "question": "How do //= and %= differ?",
      "answer": "//= stores the floor quotient, while %= stores the remainder. Starting at 10 and using 3 gives 3 and 1 respectively."
    },
    {
      "question": "What happens if you use a += 1 before defining a?",
      "answer": "Python must read the old value of a. If there is no existing binding, a NameError (or UnboundLocalError in a function) is raised."
    },
    {
      "question": "Is a =+ 5 the same as a += 5?",
      "answer": "No. a =+ 5 assigns positive 5; a += 5 adds 5 to the existing value."
    },
    {
      "question": "What happens with a = -10; a //= 3?",
      "answer": "The result is -4 because floor division rounds down, toward negative infinity, rather than truncating toward zero."
    },
    {
      "question": "Are x += y and x = x + y always interchangeable?",
      "answer": "For ordinary numeric values they give the same result. For mutable objects such as lists, += can mutate the original object; + usually creates a new object."
    }
  ]
};
