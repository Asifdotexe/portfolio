---
layout: post
title: "Reproducing: Deep Residual Learning for Image Recognition"
author: Asif Sayyed
date: 2026-12-12
excerpt: This blog is just documenting my understanding of the paper and just verbatim things I do while reproducing it.
tags:
  - reproduce-papers
  - learning
  - statistics
  - analysis
---

### What is the paper about?

The paper that I am going to discuss today is called [Deep Residual Learning for Image Recognition](https://arxiv.org/pdf/1512.03385), and it points out one interesting issue with neural networks: the degradation problem.

Now the term "degradation problem" sounds imposing, but what does it really mean?

What it means is that when a deep neural network starts converging, adding more layers can end up degrading its accuracy instead of making it better.

This is shown nicely in Figure 1 of the paper:

![Training and testing error](../assets/notes_assets/reproduce-papers/deep-residual-fig-1.png)

Now how could this happen? Let's rule out the obvious non-offenders:

1. This isn't happening because of overfitting, because as we see in the graph above, both the training and testing results show that a 56-layer model is clearly worse than a 20-layer one.

2. Nope, the culprit isn't vanishing or exploding gradients {% sidenote "vanish-or-explode" %} The signal either shrinks and dies (becomes near zero), causing early layers to stop learning, or blows up to NaN as it is multiplied across many layers. {% endsidenote %} because this paper makes it clear that their deep plain networks {% sidenote "deep-plain" %} You will hear this term a lot in the paper: "plain network" means a standard CNN with no residual shortcuts (i.e., no adding input straight to output bypassing some layers), and we call it "deep" because it stacks many layers. {% endsidenote %} were using Batch Normalization (understanding how Batch Normalization works will really help here; folks who are already well versed can skip the next section).

### A little refresher on Batch Normalization for every reader's benefit

![BatchNormalization](../assets/notes_assets/reproduce-papers/deep-residual-bn.jpg)

So what is a Batch Normalization layer? It is simply a layer that adjusts the activation values.

Say we have a lot of layers, and some layers output activation values around `0.0021` while others output huge numbers like `51,423`.

This huge variance causes downstream layers to constantly readjust to the shifting distribution, which slows down or hurts the learning process not ideal.

With Batch Normalization, we fix this in two steps:
1. We standardize the activations: we measure the mean ($\mu_B$) and variance ($\sigma_B^2$) of the batch and rescale them to have zero mean and unit variance roughly a standard normal distribution where ~68% of values lie between `-1` and `+1`.
$$\hat{x}_i = \frac{x_i - \mu_B}{\sqrt{\sigma_B^2 + \epsilon}}$$
2. We then scale and shift the normalized values. Why? Because forcing every layer's output to stay strictly centered at `0` with variance `1` can limit what the layer can represent especially when an activation like ReLU {% sidenote "relu" %} An activation function defined as $\text{ReLU}(x) = \max(0, x)$. In simple terms, it leaves positive values unchanged and turns negative values into zero to add nonlinearity (fun fact: neurons can still [die (the dying ReLU problem)](https://datascience.stackexchange.com/questions/5706/what-is-the-dying-relu-problem-in-neural-networks)). {% endsidenote %} comes right after Batch Normalization and zeros out every negative number. So Batch Normalization learns two parameters per channel to restore representational capacity (including the identity transform if needed):

    - Stretch ($\gamma$, aka Gamma) controls how wide the distribution should be (in simple terms, it multiplies every number in a channel by $\gamma$). {% sidenote "gamma" %} If $\gamma = 2$, values in $[-1, 1]$ stretch out to $[-2, 2]$ (stronger contrast between high and low activations). If $\gamma = 0.5$, they shrink to $[-0.5, 0.5]$ (softer contrast). {% endsidenote %}
    - Shift ($\beta$, aka Beta) controls where the center should sit (in simple terms, it slides the entire number line left or right). {% sidenote "beta" %} If $\beta = +1.5$, a distribution centered at `0` slides to center at `+1.5`, so more values stay positive and aren't truncated by ReLU. If $\beta = -1.5$, it slides left, causing ReLU to zero out more values. {% endsidenote %}

Now the reason I spent time on Batch Normalization is because in this paper, every convolution is immediately followed by Batch Normalization specifically, a 2-layer residual block follows `Conv -> BatchNorm -> ReLU -> Conv -> BatchNorm`, then adds the skip connection `+ x`, and only *after* that applies the final `ReLU`.

Okay, now that we understand the fundamentals, what is the core problem this paper is trying to explain and solve?

### The core hypothesis: plain layers struggle to "do nothing"

I'll try to keep this simple and intuitive.

Suppose we have a 20-layer network that has already found a great representation of our dataset (in this case, a bunch of images).

When we stack 36 more layers on top of the existing 20 to make it 56 layers deep, the best-case fallback for those 36 extra layers is to *at least* do nothing just passing the signal forward without touching it. {% sidenote "identity" %} This is called an identity mapping, where output $H(x)$ equals input $x$. {% endsidenote %}

From the title of this section, it isn't a surprise that plain layers struggle to "do nothing" so let's spend a moment understanding why.

In a typical setting, a neural network pushes your input ($x$) through learned weights, matrix multiplications, and nonlinear activations like ReLU:

$$H(x) = \text{ReLU}(W_2 \cdot \text{ReLU}(W_1 x))$$

If we want those layers to just copy our input ($x$) unchanged, gradient descent has to carefully coordinate $W_1$ and $W_2$ across multiple nonlinear layers so that the final output somehow equals $x$.

In practice, optimizers struggle with this and end up distorting the signal instead, which is why a deeper plain network ends up with worse training error than a shallower one.

So if plain layers can't easily learn the identity mapping, how shall we proceed? This is the cool part of the paper.

### Leave the residual to me!

![Fig 2. Residual learning](../assets/notes_assets/reproduce-papers/residual-learning-fig-2.png)

Instead of asking a block of layers to output the whole answer $H(x)$, ResNet adds a skip connection that passes the input ($x$) straight through and asks the layers to only learn the change (the residual) $F(x)$:

$$H(x) = F(x) + x$$

Now let's revisit the idea of an extra block's optimal job being to "do nothing".

We saw that a plain network must tune weights carefully so that a chain of nonlinear layers reconstructs the exact input.

With ResNet, if the identity mapping is optimal, the solver can simply push the weights ($W_1, W_2$, and the BatchNorm shift $\beta$) toward `0`, making $F(x) = 0$:

$$H(x) = F(x) + x$$

$$H(x) = 0 + x$$

$$H(x) = x$$

This means $H(x)$ becomes $x$ naturally. Equivalently, the layers are learning the residual function:

$$F(x) := H(x) - x$$

Where:
- $F(x)$ is the residual function.
- $:=$ denotes a definition rather than solving an equation.
- $H(x)$ is the desired underlying mapping the value we want the block of layers to produce given input $x$.
- $- x$ subtracts the original input $x$ from the desired value $H(x)$, leaving behind only the difference between what we want and what we started with.

That covers the core math you need to know let's move on to the experimental setup in the paper.

### It is always about the data, isn't it?

#### Dataset used
The dataset used for the CIFAR-10 experiments is [CIFAR-10](https://cave.cs.toronto.edu/kriz/cifar.html), which contains 60,000 color images at 32x32 pixels across 10 classes. {% sidenote "classes" %} The classes are mutually exclusive: airplane, automobile (includes sedans and SUVs, no pickup trucks), bird, cat, deer, dog, frog, horse, ship, and truck (big trucks only, again no pickup trucks). {% endsidenote %}

#### How did they split it up?
The train/test split is 50,000 training images and 10,000 testing images.

_Note: they used just these two sets 50,000 for training and 10,000 for testing, with no separate validation split which is a key detail for reproducing the reported metrics._

#### Did they perform any preprocessing?

Yes, they did a few things:
- They applied per-pixel mean subtraction across the training set {% sidenote "subtraction" %} Subtracting the average image across the 50,000 training photos centers each pixel's distribution around zero, which helps weight updates converge faster. {% endsidenote %}.
- They padded 4 pixels on each side (making it 40x40), randomly cropped a 32x32 patch {% sidenote "padding" %} CIFAR-10 only has 5,000 training images per class and objects tend to sit near the center; random cropping prevents the model from overfitting to centered pixel positions. {% endsidenote %}, and applied random horizontal flips {% sidenote "free-doubling" %} This effectively doubles the training variations without adding new images a horizontally mirrored frog is still a frog. Note that they intentionally avoided vertical flips, since an upside-down horse or car isn't a realistic test image. {% endsidenote %}.

_Note: they didn't do any multi-crop testing for evaluation they just used the unpadded original 32x32 images._

### Model architecture?

For this, it is explained really well in the paper itself you can read [Section 4.2 on page 7](https://arxiv.org/pdf/1512.03385). The explanation is clear, so I'll save myself from reiterating all of it here.

### Time to understand the training & evaluation setup

#### Before training

We start with "He initialization" (aka Kaiming initialization). In simple terms, this sets the starting scale for all weights before training begins. If the initial weights are too large, activations explode across layers; if they are too small, signals shrink to zero. Kaiming initialization scales the random weights specifically to account for ReLU (which zeros out half of the pre-activations, as we saw earlier).

#### During training

Here are the training hyperparameters from the paper:
- Standard stochastic gradient descent (SGD) with a momentum of `0.9`
  - Momentum prevents learning from slowing down in flat/noisy directions and helps us converge faster.
- Weight decay of `0.0001`
  - A penalty to prevent overfitting and keep weights from growing needlessly large.
- Minibatch size of `128`
  - Instead of looking at all 50,000 images at once (too slow) or 1 image at a time (too noisy), the model looks at 128 images per step, calculates the error, and updates the weights.
- Learning rate schedule (`0.1` $\to$ `0.01` $\to$ `0.001`)
  - Recall the minibatch size of 128: $50{,}000 \div 128 \approx 391$ steps per epoch, so 64,000 steps is roughly 164 full passes through the dataset.
  - We start with a learning rate of `0.1` to make fast progress early, then divide it by 10 at step 32,000 (`0.01`) and again at step 48,000 (`0.001`) so the model settles into a good minimum without overshooting.
  - One nuance to call out: for the 110-layer network, training is extra sensitive at the very start, so instead of starting at `0.1`, they warm up with `0.01` until the training error drops below 80% (~400 iterations) before increasing the learning rate to `0.1`.

#### Time to judge now, evaluation time

To refresh our memory (because this journal is awful and boring to read {% sidenote "complain" %} Complain to me about this journal at `hello@sayyedasif.com`, or just say hi! {% endsidenote %}), we are testing on 10,000 unseen test images across 10 output classes.

What we check is **Top-1 accuracy**, meaning whether the model's single highest-probability prediction matches the true label. Conversely, the paper reports **Top-1 error**, which is simply $100\% - \text{Top-1 accuracy}$. Here are the results from Table 6:

![Table 6. Classification error on CIFAR-10 test set](../assets/notes_assets/reproduce-papers/top1-error-table-6.png)

If we look at the Top-1 error for 20 layers, it is `8.75%` (i.e., Top-1 accuracy of `91.25%`), and for 110 layers it improves to `6.43%` error (`93.57%` Top-1 accuracy).

Notice that the accuracy climbs as we go from 20 layers to 110 layers the exact opposite of the degradation problem we saw in the plain network.
