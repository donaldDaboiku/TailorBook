<?php

use App\Http\Middleware\EnsureDemoAccountIsReadOnly;
use App\Http\Middleware\EnsureUserIsAdmin;
use App\Http\Middleware\EnsureUserNotSuspended;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->trustProxies(at: '*');
        $middleware->append(SecurityHeaders::class);
        $middleware->alias([
            'admin' => EnsureUserIsAdmin::class,
            'active' => EnsureUserNotSuspended::class,
            'demo.readonly' => EnsureDemoAccountIsReadOnly::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (NotFoundHttpException $exception, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            $previous = $exception->getPrevious();
            if (! $previous instanceof ModelNotFoundException) {
                // abort(404, '…') and firstOrFail() already carry a clear message.
                if (is_string($exception->getMessage()) && $exception->getMessage() !== '') {
                    return null;
                }

                return response()->json(['message' => 'That record was not found.'], 404);
            }

            $model = class_basename((string) $previous->getModel());
            $message = match ($model) {
                'Customer' => 'Client not found. Tap Sync now, then try again.',
                'CustomerJob' => 'Job not found. Tap Sync now, then try again.',
                'Measurement' => 'Measurement not found. Tap Sync now, then try again.',
                'Payment' => 'Payment not found. Tap Sync now, then try again.',
                default => 'That record was not found.',
            };

            return response()->json(['message' => $message], 404);
        });
    })->create();
